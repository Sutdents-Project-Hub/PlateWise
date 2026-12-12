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
import { classify } from "../src/photo";
const { meals, visits } = demo();
const m = meals[0],
  d = m.dishes[0],
  v = visits[0],
  target = { ...m, date: day(1) };
test("示範資料符合格式，拒收不合理秤重和日期", () => {
  expect(space.parse(demo()).meals).toHaveLength(24);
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
test("以總人次加權並區分零值和缺少係數", () => {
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
test("只提醒同店同菜最近一次，有吃完就解除", () => {
  expect(reminders(visits, " " + v.shop)).toEqual([v]);
  expect(
    reminders([{ ...v, date: day(), left: 0 }, ...visits], v.shop),
  ).toEqual([]);
  expect(reminders(visits, "別家")).toEqual([]);
});
test("回測依日期預測，不使用當天、未來或缺餐樣本", () => {
  expect(forecast(meals.slice(0, 2), d.name, target).result).toBeNull();
  const f = forecast(meals, d.name, m);
  expect(f.n).toBe(23);
  expect(forecast([{ ...m, people: 1 }, ...meals.slice(1)], d.name, m)).toEqual(
    f,
  );
  expect(
    forecast([{ ...m, short: true }, ...meals.slice(1)], d.name, target).n,
  ).toBe(23);
  expect(f.result?.trials).toBe(18);
});
test("有活動訊號時可學習，不從餐盤丟棄量直接扣除需求", () => {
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
test("匯出防止試算表公式並維持正確人次", () => {
  const text = csv({ ...demo(), meals: [{ ...m, action: "=1+1" }] }, "demo");
  expect(text).toContain("'=1+1");
  expect(text.split("\n")[2]).toContain(',"",');
});
test("照片限菜單比對，相近與未知食物須人工確認", () => {
  const s = [
    { name: "A", features: [1, 0] },
    { name: "B", features: [0, 1] },
  ];
  expect(classify(s, [1, 0], ["A", "B"]).clear).toBe(true);
  expect(classify(s, [0.5, 0.5], ["A", "B"]).clear).toBe(false);
  expect(classify(s, [1, 0], ["B"]).clear).toBe(false);
});

test("試行只用開始前的同菜單同活動對照，一餐只能配對一次", () => {
  const lunch = { ...m, event: false };
  const rows = [
    lunch,
    { ...lunch, date: day(-2) },
    { ...lunch, action: "", date: day(-1) },
    { ...lunch, action: "", date: day(-3), dishes: [...m.dishes].reverse() },
    { ...lunch, action: "", date: day(-4), event: true },
    { ...lunch, action: "", date: day(-5), dishes: [d] },
  ];
  const result = compare(rows, m.action);
  expect(result.before.map((m) => m.date)).toEqual([day(-3)]);
  expect(result.after).toEqual([lunch]);
  expect(result.skipped).toBe(1);
  expect(compare(rows, "").after).toEqual([]);
});

test("舊備份補上空白追蹤表，同餐同菜不可重複預測", () => {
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
