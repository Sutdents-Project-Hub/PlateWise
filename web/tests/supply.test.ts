import { recentPreparation } from "../src/plan/history";
import { homeDemo } from "../src/home-core";
import { rescueDemo } from "../src/rescue-core";
import { reviewDemo } from "../src/review/findings";
import { attendance } from "../src/supply/attendance";
import { expect, test, vi } from "vitest";
import { demo, day, nextLunch, space } from "../src/core";
import { forecast } from "../src/forecast";
import { decide } from "../src/supply/decision";
import { replay, summarize } from "../src/supply/backtest";
const { meals } = demo();
const dish = meals[0].dishes[0].name;
test("Convert per-person residuals to grams before quantiles and batch rounding", () => {
  const errors = [-2, -1, 0, 2, 5].map((taken) => ({ people: 0, taken }));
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

const lunch = (i: number, people: number, grams: number, event = false) => ({
  ...meals[0],
  date: day(i),
  people,
  event,
  short: false,
  pending: false,
  action: "",
  dishes: [{ ...meals[0].dishes[0], prepared: grams, unserved: 0, plate: 0 }],
});
test("Headcount errors stay in diners while appetite errors grow with the crowd", () => {
  const same = (people: number, taken: number) =>
    Array.from({ length: 5 }, () => ({ people, taken }));
  // 100 g per diner. Ten more guests add 1 kg at any size.
  expect(decide(6000, 60, same(10, 0), 0, 4, 1)?.prepare).toBe(7000);
  expect(decide(18000, 180, same(10, 0), 0, 4, 1)?.prepare).toBe(19000);
  expect(decide(6000, 60, same(0, 10), 0, 4, 1)?.prepare).toBe(6600);
  expect(decide(18000, 180, same(0, 10), 0, 4, 1)?.prepare).toBe(19800);
  expect(decide(18000, 180, same(10, 10), 0, 4, 1)?.prepare).toBe(20900);
});
test("Replay skips lunches that still need weighing", () => {
  const rows = [
    ...Array.from({ length: 10 }, (_, i) => lunch(i - 12, 100, 10000)),
    { ...lunch(-1, 100, 50000), pending: true },
  ];
  const expected = replay(rows.slice(0, 10), dish, 4, 500);
  expect(expected.length).toBeGreaterThan(0);
  expect(replay(rows, dish, 4, 500)).toEqual(expected);
  rows.splice(5, 0, { ...lunch(-20, 100, 50000), pending: true });
  expect(replay(rows, dish, 4, 500)).toEqual(expected);
});
test("Buffers use the errors of past estimates as they were made", () => {
  // Event days take twice as much. Once learned, errors stay small.
  const rows = Array.from({ length: 200 }, (_, i) =>
    lunch(i - 200, 100, i % 2 ? 20000 : 10000, i % 2 === 1),
  );
  for (const n of [121, 160, 200]) {
    const past = rows.slice(0, n);
    const target = { date: day(n - 200), event: n % 2 === 1 };
    const { people, predicted } = attendance(past, target);
    for (const f of [
      forecast(past, dish, { ...target, people, predicted, ratio: 9 }),
      forecast(past, dish, { ...target, people, ratio: 9 }),
    ]) {
      const q = f.result!.decision!;
      expect(f.result!.selected).toBe("event");
      expect(q.upper - q.lower).toBeLessThan(1000);
      expect(q.prepare).toBeLessThanOrEqual(target.event ? 20500 : 10500);
    }
  }
  // History older than three windows cannot change the result.
  const target = { date: day(), event: false, people: 100 };
  const odd = rows.map((m, i) => (i < 20 ? lunch(i - 200, 100, 90000) : m));
  expect(forecast(odd, dish, target)).toEqual(forecast(rows, dish, target));
});
test("Name the attendance method actually used and drop ranges for old history", () => {
  const rows = Array.from({ length: 80 }, (_, i) => ({
    date: day(i - 80),
    event: i < 60 && i % 2 === 1,
    people: i < 60 && i % 2 === 0 ? 80 : 120,
  }));
  expect(attendance(rows, { date: day(), event: true })).toMatchObject({
    people: 120,
    method: "five",
  });
  expect(attendance(rows, { date: day(), event: false }).range).not.toBeNull();
  expect(attendance(rows, { date: day(70), event: false })).toMatchObject({
    range: null,
    stale: true,
    latest: day(-1),
  });
});

test("Event days are calibrated on event errors once there are twenty", () => {
  // Same menu and appetite. Regular lunches swing by 6 diners, events by 18.
  const rows = Array.from({ length: 120 }, (_, i) => {
    const event = i % 2 === 1;
    const people = (event ? 180 : 60) + (i % 4 < 2 ? 1 : -1) * (event ? 18 : 6);
    return lunch(i - 120, people, people * 100, event);
  });
  const ask = (event: boolean, history = rows) => {
    const target = { date: day(), event, batch: 1 };
    const { people, predicted } = attendance(history, target);
    return forecast(history, dish, { ...target, people, predicted }).result!;
  };
  const regular = ask(false),
    event = ask(true);
  expect(regular).toMatchObject({ alike: 30, enough: true });
  expect(event).toMatchObject({ alike: 30, enough: true });
  const spread = (r: typeof event) => r.decision!.upper - r.decision!.lower;
  expect(spread(event)).toBeGreaterThan(spread(regular) * 2);
  // Few events so far: say so and fall back to every error.
  const few = rows.filter((m, i) => !m.event || i > 100);
  expect(ask(true, few)).toMatchObject({ alike: 10, enough: false });
});
test("Rounding dust never opens another batch or lifts the shortage floor", () => {
  const eight = Array.from({ length: 8 }, (_, i) => lunch(i - 8, 11, 1000));
  const target = { date: day(), event: false, batch: 1000 };
  expect(
    forecast(eight, dish, { ...target, people: 11 }).result?.decision,
  ).toMatchObject({ prepare: 1000, raised: false, risk: 1 / 6 });
  const short = [
    ...Array.from({ length: 8 }, (_, i) => lunch(i - 9, 7, 800)),
    { ...lunch(-1, 7, 900), short: true },
  ];
  expect(
    forecast(short, dish, { ...target, people: 7, batch: 900 }).result?.decision
      ?.prepare,
  ).toBe(900);
  // One real gram over still needs the next batch.
  const none = Array.from({ length: 5 }, () => ({ people: 0, taken: 0 }));
  expect(decide(1001, 11, none, 0, 4, 1000)?.prepare).toBe(2000);
});
test("A day without an estimate adds no calibration error", () => {
  const rows = Array.from({ length: 30 }, (_, i) => lunch(i - 30, 100, 10000));
  const target = { date: day(), event: false, people: 100, batch: 1 };
  // 250 diners is more than twice anything seen, so no estimate was shown.
  const odd = [...rows.slice(0, 20), lunch(-10, 250, 90000), ...rows.slice(21)];
  const usual = forecast(rows, dish, target).result!;
  const after = forecast(odd, dish, target).result!;
  expect(after.alike).toBe(usual.alike - 1);
});

test("Compare only previous weighed, matching lunches with this dish and no shortage", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({
    ...meals[0],
    date: day(-i),
    pending: i === 1,
    short: i === 2,
    event: i !== 3,
    dishes: [
      {
        ...meals[0].dishes[0],
        name: i === 4 ? "Noodles" : "Rice",
        prepared: i * 1000,
        unserved: i * 100,
      },
    ],
  })).reverse();
  const compare = (name: string, event = true, prepare = 6500) =>
    recentPreparation(rows, name, day(), event, prepare, 500);
  expect(compare(" rice ")).toEqual({
    count: 5,
    prepared: 7000,
    unserved: 700,
    change: -500,
  });
  expect(compare("Rice", false)).toEqual({
    count: 1,
    prepared: 3000,
    unserved: 300,
    change: 3500,
  });
  expect(compare("Noodles", true, 4499)).toEqual({
    count: 1,
    prepared: 4000,
    unserved: 400,
    change: 0,
  });
  expect(compare("Tofu")).toBeNull();
});

test("Rolling demo suggests less than logged event preparation over two weeks", () => {
  const rice = new Set<number>();
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    for (let i = 0; i < 14; i++) {
      vi.setSystemTime(new Date(2026, 11, 22 + i, 12));
      const { meals } = space.parse({
        ...demo(),
        ...homeDemo(),
        ...rescueDemo(),
        ...reviewDemo(),
      });
      const menu = meals[0].dishes.map((d) => d.name);
      const date = nextLunch();
      expect([0, 6]).not.toContain(new Date(date).getUTCDay());
      const { people, predicted } = attendance(meals, { date, event: true });
      expect(people).toBeLessThan(
        attendance(meals, { date, event: false }).people,
      );
      for (const name of new Set(
        meals.flatMap((m) => m.dishes.map((d) => d.name)),
      )) {
        const result = forecast(meals, name, {
          date,
          event: true,
          people,
          predicted,
          menu: menu.includes(name)
            ? menu
            : menu.map((d, j) => (j === 2 ? name : d)),
          ratio: 4,
          batch: 500,
        }).result!;
        const prepare = result.decision!.prepare;
        // The figures quoted in docs/competition.md.
        if (name === "Rice") rice.add(prepare);
        expect(prepare).toBeLessThan(
          recentPreparation(meals, name, date, true, prepare, 500)!.prepared,
        );
      }
    }
    expect([...rice]).toEqual([16500]);
  } finally {
    vi.useRealTimers();
  }
});
