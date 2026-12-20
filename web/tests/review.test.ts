import { test, expect } from "vitest";
import { demo, space, type Meal } from "../src/core";
import { findings, reviewDemo, assess, interval } from "../src/review/findings";

const meals = demo().meals;
const trial = reviewDemo().trials[0];
function sample(seed: number) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * 30) * 100;
  };
  return meals.map((m) => ({
    ...m,
    people: 100,
    dishes: m.dishes.map((d) => ({
      ...d,
      plate: random(),
      unserved: random(),
    })),
  }));
}
test("finds planted changes, ranks estimated grams and guards shortages", () => {
  const rows = sample(13);
  for (const m of rows.slice(0, 7)) {
    m.dishes[0].plate += 8000;
    m.dishes[1].unserved += 4000;
  }
  const f = findings(rows);
  expect(f[0]).toMatchObject({
    dish: "Rice",
    kind: "plate",
    cause: "portion",
    strong: true,
  });
  expect(f[1].kind).toBe("unserved");
  expect(f[0].excess).toBeGreaterThan(f[1].excess);
  rows[0].short = true;
  expect(findings(rows).some((r) => r.cause === "portion")).toBe(false);
  expect(findings(rows.slice(0, 11))).toEqual([]);
});
test("simulated event days and pre-registered trial", () => {
  expect(findings(meals)[0].kind).toBe("event");
  expect(space.safeParse({ ...demo(), ...reviewDemo() }).success).toBe(true);
  expect(assess(meals, trial).result?.verdict).toBe("worked");
  expect(
    assess(
      meals.map((m) => ({ ...m, short: !!m.action })),
      trial,
    ).result?.verdict,
  ).toBe("worse");
  expect(
    assess(
      meals.filter((m) => m.action),
      trial,
    ).result?.verdict,
  ).toBe("insufficient");
});
test("no early verdict or counting before start, after closure or under another action", () => {
  expect(assess(meals, { ...trial, start: meals[5].date })).toEqual({
    count: 6,
  });
  expect(assess(meals, { ...trial, closed: meals[2].date })).toEqual({
    count: 5,
  });
  expect(assess(meals, { ...trial, action: "other" })).toEqual({ count: 0 });
  expect(
    assess(meals, { ...trial, lunches: 5 }).result?.after.map((m) => m.id),
  ).toEqual(["m2", "m3", "m4", "m5", "m6"]);
});
test("three paired differences of -3, -2 and -1 have extreme means with probability 1/27 each", () => {
  const row = (plate: number): Meal => ({
    ...meals[0],
    people: 1,
    dishes: [{ ...meals[0].dishes[0], plate, unserved: 0 }],
  });
  expect(interval([4, 4, 4].map(row), [1, 2, 3].map(row))).toEqual([-3, -1]);
});
test("family-wise false finding rate under independent noise", () => {
  let hits = 0;
  for (let i = 1; i <= 500; i++) if (findings(sample(i * 7919)).length) hits++;
  console.log("Noise reviews with findings:", hits, "/ 500");
  expect(hits).toBeLessThanOrEqual(25);
});

test("unchanged waste misses the target and a zero baseline cannot support a percentage", () => {
  for (const plate of [10, 0]) {
    const rows = meals.map((m) => ({
      ...m,
      dishes: [{ ...m.dishes[0], plate: plate * m.people, unserved: 0 }],
    }));
    const result = assess(rows, trial).result;
    expect(result).toMatchObject({
      verdict: "unclear",
      bounds: [0, 0],
      reached: plate ? false : null,
    });
  }
});
