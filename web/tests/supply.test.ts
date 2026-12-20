import { expect, test } from "vitest";
import { demo, day, space } from "../src/core";
import { forecast } from "../src/forecast";
import { decide } from "../src/supply/decision";
import { replay } from "../src/supply/backtest";
const { meals } = demo();
const dish = meals[0].dishes[0].name;
test("Convert per-person residuals to grams before quantiles and batch rounding", () => {
  const errors = [-2, -1, 0, 2, 5];
  expect(decide(1000, 10, errors, 0, 4, 25)).toEqual({
    prepare: 1025,
    lower: 950,
    upper: 1050,
    risk: 0.2,
    surplus: 22,
  });
  expect(decide(1000, 10, errors.slice(1), 0)).toBeNull();
  expect(() => decide(1000, 10, errors, 0, 4, 0)).toThrow();
  expect(
    [1, 2, 4, 9].map((r) => decide(1000, 10, errors, 0, r, 25)?.prepare),
  ).toEqual([1000, 1025, 1025, 1050]);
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
      decision: { prepare: 3100, lower: 2000, upper: 2000 },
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

test("Replay estimates attendance from prior lunches and marks a costly shortfall", () => {
  const rows = meals
    .slice(0, 9)
    .map((m, i) => ({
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
      prepare: 1000,
      left: 0,
      missing: 1000,
      worse: true,
    },
  ]);
});
