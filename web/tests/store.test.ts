import { expect, test } from "vitest";
import { day, demo, space, weighed } from "../src/core";
import { forecast } from "../src/forecast";
import { homeDemo } from "../src/home-core";
import { rescueDemo } from "../src/rescue-core";
import { reviewDemo } from "../src/review/findings";

const partner = {
  id: "p",
  name: "Harbor Food Bank",
  kind: "foodbank",
  km: 2,
  capacity: 5000,
  storage: ["hot"],
  open: "09:00",
  close: "18:00",
  avoid: [],
};
const surplus = {
  id: "s",
  meal: null,
  food: "Rice",
  grams: 1000,
  storage: "hot",
  allergens: [],
  made: "2026-12-01T04:00:00Z",
  useBy: "2026-12-01T06:00:00Z",
  checks: { unserved: true, temperature: true, covered: true, labelled: true },
  status: "collected",
  partner: "p",
  collected: 900,
  people: null,
  closed: "2026-12-01T05:00:00Z",
};
test("Load version 1 records saved before rescue and household data existed", () => {
  const { meals, visits } = demo();
  const old = meals.map((m) => {
    const copy: Partial<typeof m> = { ...m };
    delete copy.weather;
    return copy;
  });
  const parsed = space.parse({ meals: old, visits, samples: [] });
  expect(parsed.meals[0].weather).toBeNull();
  expect(parsed).toMatchObject({
    partners: [],
    surplus: [],
    waste: [],
    pantry: [],
    household: { people: 4, meals: 10 },
  });
});
test("Accept bundled demo data and reject inconsistent surplus", () => {
  const base = { ...demo(), ...rescueDemo(), ...homeDemo(), ...reviewDemo() };
  expect(space.safeParse(base).success).toBe(true);
  const ok = { ...demo(), partners: [partner], surplus: [surplus] };
  expect(space.safeParse(ok).success).toBe(true);
  for (const bad of [
    { ...surplus, partner: "missing" },
    { ...surplus, partner: null },
    { ...surplus, collected: 1001 },
    { ...surplus, useBy: surplus.made },
  ])
    expect(space.safeParse({ ...ok, surplus: [bad] }).success).toBe(false);
  expect(space.safeParse({ ...ok, surplus: [surplus, surplus] }).success).toBe(
    false,
  );
  expect(
    space.safeParse({
      ...demo(),
      waste: [
        {
          id: "w",
          date: day(2),
          food: "a",
          grams: 1,
          cause: "unused",
          note: "",
        },
      ],
    }).success,
  ).toBe(false);
});
test("Keep a saved forecast interval complete and ordered", () => {
  const p = {
    date: day(1),
    created: day(),
    people: 10,
    event: false,
    dish: "Rice",
    expected: 100,
    model: false,
  };
  const ok = (extra: object) =>
    space.safeParse({ ...demo(), predictions: [{ ...p, ...extra }] }).success;
  expect(ok({})).toBe(true);
  expect(ok({ lower: 80, upper: 120 })).toBe(true);
  expect(ok({ lower: 80 })).toBe(false);
  expect(ok({ lower: 120, upper: 80 })).toBe(false);
});
test("Reject a waste-free day that also has waste, and a trial backdated after its start", () => {
  const waste = [
    { id: "w", date: day(), food: "a", grams: 1, cause: "unused", note: "" },
  ];
  const ok = (extra: object) =>
    space.safeParse({ ...demo(), ...extra }).success;
  expect(ok({ waste, clear: [day(-1)] })).toBe(true);
  expect(ok({ waste, clear: [day()] })).toBe(false);
  expect(ok({ clear: [day(), day()] })).toBe(false);
  const trial = {
    id: "t",
    action: "Two sizes",
    dish: null,
    cause: "portion",
    start: day(1),
    lunches: 5,
    target: 10,
    created: day(),
    closed: null,
    note: "",
  };
  expect(ok({ trials: [trial] })).toBe(true);
  expect(ok({ trials: [{ ...trial, start: day(-1) }] })).toBe(false);
});
test("Keep lunches that still need weighing out of forecasts", () => {
  const { meals } = demo();
  const target = { date: day(1), people: 100, event: false };
  const waiting = { ...meals[0], pending: true };
  const rows = [waiting, ...meals.slice(1)];
  expect(weighed(rows)).toEqual(meals.slice(1));
  const name = meals[0].dishes[0].name;
  expect(forecast(rows, name, target)).toEqual(
    forecast(meals.slice(1), name, target),
  );
});
