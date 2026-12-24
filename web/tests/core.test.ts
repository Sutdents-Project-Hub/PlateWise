import { compare } from "../src/core";
import { expect, test } from "vitest";
import {
  csv,
  day,
  demo,
  feedback,
  reminders,
  space,
  suggestion,
  totals,
} from "../src/core";
import { forecast } from "../src/forecast";
const { meals, visits } = demo();
const m = meals[0],
  d = m.dishes[0],
  v = visits[0],
  target = { ...m, date: day(1) };
test("Validate demo records and reject impossible weights or dates", () => {
  expect(space.parse(demo()).meals).toHaveLength(40);
  for (const bad of [
    { ...m, people: 0 },
    { ...m, date: day(2) },
    { ...m, dishes: [d, d] },
    { ...m, dishes: [{ ...d, plate: d.prepared }] },
  ])
    expect(space.safeParse({ meals: [bad], visits, samples: [] }).success).toBe(
      false,
    );
});
test("Weight by attendance and distinguish missing factors from zeros", () => {
  const a = {
    ...m,
    people: 5,
    dishes: [
      { ...d, prepared: 200, plate: 15, unserved: 5, price: 0, carbon: null },
    ],
  };
  expect(totals([a, { ...a, people: 15 }])).toMatchObject({
    waste: 40,
    plate: 30,
    unserved: 10,
    per: 2,
    rate: 10,
    price: 0,
    carbon: null,
  });
  expect(feedback([a, a]).portion).toBe(2 * a.votes.portion);
  expect(suggestion([{ ...a, short: true }])).toBe("short");
});
test("Clear a reminder after finishing the same dish at the same restaurant", () => {
  expect(reminders(visits, " " + v.shop)).toEqual([v]);
  expect(
    reminders([{ ...v, date: day(), left: 0 }, ...visits], v.shop),
  ).toEqual([]);
  expect(reminders(visits, "Another shop")).toEqual([]);
});
test("Exclude target, future and shortage days from rolling forecasts", () => {
  expect(forecast(meals.slice(0, 2), d.name, target).result).toBeNull();
  const f = forecast(meals, d.name, m);
  expect(f.n).toBe(39);
  expect(forecast([{ ...m, people: 1 }, ...meals.slice(1)], d.name, m)).toEqual(
    f,
  );
  expect(
    forecast([{ ...m, short: true }, ...meals.slice(1)], d.name, target).n,
  ).toBe(39);
  expect(f.result?.trials).toBe(34);
});
test("Learn event patterns without subtracting plate waste from demand", () => {
  const rows = meals.map((r, i) => ({
    ...r,
    event: i % 2 === 1,
    people: 100,
    dishes: [
      { ...d, prepared: 10000, unserved: i % 2 ? 5000 : 0, plate: 2000 },
    ],
  }));
  const f = forecast(rows, d.name, { ...target, people: 100, event: false });
  expect(f.result?.useModel).toBe(true);
  expect(f.result!.estimate).toBeGreaterThan(9000);
  const flat = rows.map((r) => ({
    ...r,
    dishes: [{ ...d, prepared: 10000, unserved: 0, plate: 5000 }],
  }));
  expect(
    forecast(flat, d.name, { ...target, people: 100 }).result,
  ).toMatchObject({ estimate: 10000, useModel: false });
});
test("Protect CSV cells and count each attendance figure once", () => {
  const text = csv({ ...demo(), meals: [{ ...m, action: "=1+1" }] }, "demo");
  expect(text).toContain("'=1+1");
  expect(text.split("\n")[2]).toContain(',"",');
});
test("Leave unweighed waste blank in the CSV and keep weights already taken", () => {
  const dishes = [{ ...m.dishes[0], unserved: 1500, plate: 0 }];
  const text = csv(
    { ...demo(), meals: [{ ...m, dishes, pending: true }] },
    "demo",
  );
  const [head, row] = text
    .slice(1)
    .split("\r\n")
    .map((line) => line.slice(1, -1).split('","'));
  const cell = (name: string) => row[head.indexOf(name)];
  expect(cell("weighing_pending")).toBe("1");
  expect(cell("unserved_g")).toBe("1500");
  expect(cell("plate_g")).toBe("");
  expect(Number(cell("prepared_g"))).toBeGreaterThan(0);
});
test("Match prior controls once with the same menu and event status", () => {
  const lunch = { ...m, action: "Portion options", event: false };
  const rows = [
    lunch,
    { ...lunch, date: day(-2) },
    { ...lunch, action: "", date: day(-1) },
    { ...lunch, action: "", date: day(-3), dishes: [...m.dishes].reverse() },
    { ...lunch, action: "", date: day(-4), event: true },
    { ...lunch, action: "", date: day(-5), dishes: [d] },
  ];
  const result = compare(rows, lunch.action);
  expect(result.before.map((m) => m.date)).toEqual([day(-3)]);
  expect(result.after).toEqual([lunch]);
  expect(result.skipped).toBe(1);
  expect(compare(rows, "").after).toEqual([]);
});

test("Restore legacy backups and reject duplicate dish forecasts", () => {
  const p = {
    created: day(),
    date: day(1),
    dish: "Rice",
    people: 30,
    model: false,
    expected: 2000,
    event: false,
  };
  const old = { meals, visits, samples: [] };
  expect(space.parse(old).predictions).toEqual([]);
  expect(space.safeParse({ ...old, predictions: [p] }).success).toBe(true);
  expect(
    space.safeParse({ ...old, predictions: [p, { ...p, dish: " rice " }] })
      .success,
  ).toBe(false);
});

test("Legacy backups retain their histogram samples after the teaching UI is removed", () => {
  const samples = [{ name: "Rice", features: Array(64).fill(1 / 64) }];
  expect(space.parse({ ...demo(), samples }).samples).toEqual(samples);
});
