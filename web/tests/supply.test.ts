import { attendance } from "../src/supply/attendance";
import { expect, test } from "vitest";
import { demo, day, space } from "../src/core";
import { forecast } from "../src/forecast";
import { decide } from "../src/supply/decision";
import { replay, summarize } from "../src/supply/backtest";
const { meals } = demo();
const dish = meals[0].dishes[0].name;
test("Convert per-person residuals to grams before quantiles and batch rounding", () => {
  const errors = [-2, -1, 0, 2, 5];
  expect(decide(1000, 10, errors, 0, 4, 25)).toEqual({
    prepare: 1050,
    raised: false,
    lower: 950,
    upper: 1050,
    risk: 1 / 6,
    surplus: 42,
  });
  expect(decide(1000, 10, errors.slice(1), 0)).toBeNull();
  expect(() => decide(1000, 10, errors, 0, 4, 0)).toThrow();
  expect(
    [1, 2, 4, 9].map((r) => decide(1000, 10, errors, 0, r, 25)?.prepare),
  ).toEqual([1000, 1025, 1050, 1050]);
});
test("Treat a shortage as a lower bound, never a calibration label", () => {
  const rows = meals.slice(0, 9).map((m, i) => ({
    ...m,
    people: 10,
    short: !i,
    dishes: [
      {
        ...m.dishes[0],
        prepared: i ? 1100 : 1520,
        unserved: i ? 100 : 0,
        plate: 50,
      },
    ],
  }));
  const result = forecast(rows, dish, {
    date: day(1),
    people: 20,
    event: false,
    batch: 100,
  });
  expect(result).toMatchObject({
    n: 8,
    short: 1,
    result: {
      estimate: 2000,
      decision: { prepare: 2500, raised: true, lower: 2000, upper: 2000 },
    },
  });
});
test("Changing present and future outcomes cannot change earlier fits, selection, calibration or decisions", () => {
  const target = { ...meals[6], menu: [dish] };
  const changed = meals.map((m) =>
    m.date < target.date
      ? m
      : {
          ...m,
          weather: null,
          people: 1,
          event: !m.event,
          dishes: [{ ...m.dishes[0], prepared: 999999 }],
        },
  );
  expect(forecast(changed, dish, target)).toEqual(
    forecast(meals, dish, target),
  );
  const before = (rows: typeof meals) =>
    replay(rows, dish, 4, 500).filter((r) => r.date < target.date);
  expect(before(meals).length).toBeGreaterThan(0);
  expect(before(changed)).toEqual(before(meals));
});
test("Read historical first estimates without advice or bounds", () => {
  const p = {
    created: day(),
    date: day(),
    dish,
    people: 10,
    event: false,
    expected: 1000,
    model: false,
  };
  expect(space.parse({ ...demo(), predictions: [p] }).predictions[0]).toEqual(
    p,
  );
});
test.each(["rain", "high", "menu"])(
  "Select %s for repeatable signals",
  (input) => {
    const rows = meals.map((m, i) => ({
      ...m,
      people: 10,
      event: false,
      weather: {
        rain: 0,
        high: 20,
        ...(input !== "menu" ? { [input]: (i % 2) * 10 } : {}),
      },
      dishes: [
        {
          ...m.dishes[0],
          prepared: i % 2 ? 1000 : 2000,
          unserved: 0,
          plate: 0,
        },
        ...(input === "menu" && i % 2 ? [m.dishes[1]] : []),
      ],
    }));
    expect(
      forecast(rows, dish, { ...rows[0], date: day(1), menu: [dish] }).result
        ?.selected,
    ).toBe(input);
  },
);

test("Replay uses the same attendance as the logged lunch", () => {
  const rows = meals.slice(0, 9).map((m, i) => ({
    ...m,
    people: i ? 10 : 20,
    dishes: [
      {
        ...m.dishes[0],
        prepared: i ? 1000 : 2100,
        unserved: i ? 0 : 100,
        plate: 10,
      },
    ],
  }));
  expect(replay(rows, dish, 4, 100)).toEqual([
    {
      date: rows[0].date,
      prepared: 2100,
      unserved: 100,
      prepare: 2000,
      left: 0,
      missing: 0,
      worse: false,
    },
  ]);
});

test("Bound a suspect shortage by usable portions for the same event condition", () => {
  const history = meals.map((m, i) => ({
    ...m,
    event: false,
    people: i ? 100 : 10,
    short: !i,
    dishes: [{ ...m.dishes[0], prepared: 15000, unserved: 0, plate: 0 }],
  }));
  const target = { people: 100, date: day(1), event: false };
  const f = forecast(history, dish, target).result!;
  expect(f).toMatchObject({
    capped: true,
    floorDate: history[0].date,
    estimate: 15000,
    decision: { raised: true, prepare: 19000 },
  });
  expect(f.decision!.risk).toBeCloseTo(1 / 37);
  history[0].event = true;
  expect(forecast(history, dish, target).result).toMatchObject({
    capped: false,
    decision: { raised: false, prepare: 15000 },
  });
});
test("Warn outside support and withhold extreme or stale estimates", () => {
  const rows = meals.map((m) => ({ ...m, people: 100 }));
  const get = (people: number, offset: number) =>
    forecast(rows, dish, { people, date: day(offset), event: false });
  expect(get(101, 61).support).toMatchObject({
    outside: true,
    stale: true,
    blocked: false,
  });
  expect(get(101, 61).result).not.toBeNull();
  for (const f of [get(50000, 1), get(49, 1), get(100, 181)]) {
    expect(f.support?.blocked).toBe(true);
    expect(f.result).toBeNull();
  }
});
test("Require at least ten scored trials even for a strong repeatable feature", () => {
  const rows = meals.map((m, i) => ({
    ...m,
    people: 100,
    event: i % 2 === 0,
    dishes: [
      { ...m.dishes[0], prepared: i % 2 ? 5000 : 15000, unserved: 0, plate: 0 },
    ],
  }));
  const next = { date: day(1), people: 100, event: true };
  expect(forecast(rows.slice(0, 14), dish, next).result?.selected).toBeNull();
  expect(forecast(rows, dish, next).result?.selected).toBe("event");
});
test("Include unfavorable days and weighted missing grams in totals", () => {
  const rows = [
    {
      date: day(),
      prepared: 500,
      prepare: 400,
      unserved: 50,
      left: 0,
      missing: 50,
      worse: true,
    },
    {
      date: day(-1),
      prepared: 800,
      prepare: 700,
      unserved: 200,
      left: 100,
      missing: 0,
      worse: false,
    },
  ];
  expect(summarize(rows, 4)).toEqual({
    prepared: 1300,
    prepare: 1100,
    logged: 250,
    left: 100,
    missing: 50,
    loss: 300,
    worse: 1,
  });
});

test("Use only earlier completed lunches for counts, selection, range and joint errors", () => {
  const target = { date: day(-5), event: false };
  const past = meals.filter((m) => m.date < target.date);
  const future = meals
    .filter((m) => m.date >= target.date)
    .map((m) => ({ ...m, people: 49999, event: !m.event }));
  const pending = { ...past[0], pending: true, people: 49999, date: day(-90) };
  const a = attendance(past, target);
  const changed = [...future, ...past.reverse(), pending];
  expect(attendance(changed, target)).toEqual(a);
  expect(forecast(changed, dish, { ...target, ...a })).toEqual(
    forecast(past, dish, { ...target, ...a }),
  );
  expect(a.range).not.toBeNull();
  expect(a.predicted.has(target.date)).toBe(false);
});
test("Last count fallback and a rounded five-lunch mean before selection", () => {
  const history = [1, 2, 3, 4, 6].map((people, i) => ({
    people,
    date: day(i - 5),
    event: false,
  }));
  const next = { date: day(), event: true };
  expect(attendance([], next)).toMatchObject({ people: 0, range: null });
  expect(attendance(history.slice(0, 4), next)).toMatchObject({
    people: 4,
    method: "fallback",
    range: null,
  });
  expect(attendance(history, next)).toMatchObject({
    people: 3,
    method: "five",
    range: null,
  });
});
test("Choose event attendance from previous rolling errors", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({
    date: day(i - 40),
    event: i % 2 === 0,
    people: i % 2 === 0 ? 80 : 120,
  }));
  expect(attendance(rows, { date: day(), event: false })).toMatchObject({
    method: "event",
    people: 120,
  });
  expect(attendance(rows, { date: day(), event: true })).toMatchObject({
    method: "event",
    people: 80,
  });
});
test("Automatic calibration replays total grams, manual calibration holds attendance fixed", () => {
  const rows = [10, 10, 10, 10, 10, 10, 10, 20].map((people, i) => ({
    ...meals[0],
    date: day(i - 8),
    people,
    event: false,
    dishes: [
      { ...meals[0].dishes[0], prepared: 100 * people, unserved: 0, plate: 0 },
    ],
  }));
  const target = { date: day(), event: false, batch: 1 };
  const { people, predicted } = attendance(rows, target);
  expect(people).toBe(12);
  expect(predicted.get(day(-1))).toBe(10);
  const manual = forecast(rows, dish, { ...target, people }).result;
  const automatic = forecast(rows, dish, {
    ...target,
    people,
    predicted,
  }).result;
  expect(manual?.decision).toMatchObject({
    prepare: 1200,
    lower: 1200,
    upper: 1200,
  });
  // The last lunch had 1,000 g more take than predicted at constant 100 g/diner.
  expect(automatic?.decision).toMatchObject({
    prepare: 2200,
    lower: 200,
    upper: 2200,
    surplus: 800,
  });
});
