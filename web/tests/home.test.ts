import { describe, expect, it, vi } from "vitest";
import {
  day,
  empty,
  space,
  sum,
  type Cause,
  type Pantry,
  type Visit,
  type Waste,
} from "../src/core";
import {
  addHouseholdWaste,
  addStockWaste,
  deleteWaste,
  discardedGrams,
  editPantry,
  restorePantry,
  lastPortion,
  returnable,
  unlinkedWaste,
  homeDemo,
  recentDining,
  remainingGrams,
  removePantryGrams,
  roundedPurchase,
  setClearDay,
  offsetDate,
  portionReminders,
  shoppingPlan,
  useFirst,
  wasteWeeks,
  weekStart,
} from "../src/home-core";

const today = "2026-02-04";
const household = { people: 4, meals: 10 };
const buy = (
  bought: string,
  grams: number,
  done: string | null = bought,
  useBy: string | null = null,
): Pantry => ({
  id: bought,
  food: "Cabbage",
  bought,
  grams,
  left: null,
  done,
  useBy,
});
const waste = (date: string, cause: Cause, grams: number): Waste => ({
  id: date + cause,
  date,
  food: "cabbage",
  cause,
  grams,
  note: "",
});
const pantry = [
  buy("2026-01-05", 600),
  buy("2026-01-19", 600),
  buy("2026-01-26", 600),
  buy("2026-02-04", 60, null),
];

describe("household shopping", () => {
  it("subtracts observed unused waste and credits current stock once", () => {
    const rows = [
      waste("2026-01-08", "unused", 75),
      waste("2026-01-20", "unused", 105),
    ];
    // 1,800 / 4 elapsed weeks = 450 g. 180 / 4 = 45 g discarded.
    // 450 - 45 unused - 60 currently on hand = 345 g.
    expect(
      shoppingPlan({ pantry, waste: rows, household }, household, today),
    ).toEqual([
      expect.objectContaining({
        records: 3,
        weeks: 3,
        elapsedWeeks: 4,
        average: 450,
        unused: 180,
        unusedDays: 2,
        deduction: 45,
        atHome: 60,
        needed: 345,
        buy: 350,
      }),
    ]);
  });

  it("uses only cooked waste for cooking reminders and neither cause for buying", () => {
    const rows = [
      waste("2026-01-07", "cooked", 120),
      waste("2026-01-14", "cooked", 100),
      waste("2026-01-23", "dining", 50),
      waste("2026-02-04", "dining", 100),
    ];
    const [{ buy: grams, deduction }] = shoppingPlan(
      { pantry, waste: rows, household },
      household,
      today,
    );
    expect({ grams, deduction }).toEqual({ grams: 400, deduction: 0 });
    expect(portionReminders(rows, today)).toEqual([
      { food: "cabbage", days: 2, grams: 220, reduce: 55 },
    ]);
  });

  it("requires three completed purchase weeks and two distinct unused dates", () => {
    const rows = [
      waste("2026-01-08", "unused", 200),
      { ...waste("2026-01-08", "unused", 300), id: "same-date" },
    ];
    expect(
      shoppingPlan(
        { pantry: pantry.slice(1), waste: rows, household },
        household,
        today,
      ),
    ).toEqual([]);
    expect(
      shoppingPlan({ pantry, waste: rows, household }, household, today)[0].buy,
    ).toBe(400);
  });

  it("scales by people and meals before applying a 25% cap and subtracting stock", () => {
    const data = { pantry, waste: [], household };
    // 450 × (3 × 12) / (4 × 10) - 60 = 345.
    expect(shoppingPlan(data, { people: 3, meals: 12 }, today)[0].buy).toBe(
      350,
    );
    // Double the exposure would give 900; cap at 562.5 and then subtract 60.
    expect(shoppingPlan(data, { people: 4, meals: 20 }, today)[0].buy).toBe(
      500,
    );
    // A quarter of the exposure would give 112.5; floor at 337.5 and then subtract 60.
    expect(shoppingPlan(data, { people: 2, meals: 5 }, today)[0].buy).toBe(300);
    expect(shoppingPlan(data, { people: 2, meals: 0 }, today)[0].buy).toBe(0);
  });

  it("includes an open past purchase in the baseline and only credits usable stock", () => {
    const supplies = [
      buy("2026-01-05", 600, null, "2026-01-31"),
      buy("2026-01-19", 600, null, "2026-02-04"),
      buy("2026-01-26", 600),
    ];
    expect(
      shoppingPlan(
        { pantry: supplies, waste: [], household },
        household,
        today,
      )[0],
    ).toEqual(expect.objectContaining({ atHome: 600, average: 450, buy: 0 }));
    expect(
      useFirst([...supplies, buy("2026-02-02", 60, null)]).map(
        ({ bought }) => bought,
      ),
    ).toEqual(["2026-01-05", "2026-01-19", "2026-02-02"]);
  });
});

describe("shopping weights", () => {
  it("keeps positive needs visible and rounds at the requested steps", () => {
    expect(
      [0, 0.25, 24, 74, 76, 474, 499, 500, 549, 550].map(roundedPurchase),
    ).toEqual([0, 50, 50, 50, 100, 450, 500, 500, 500, 600]);
  });

  it("keeps unrounded evidence even when the need is below the first step", () => {
    const stock = [...pantry.slice(0, 3), buy(today, 437, null)];
    const [row] = shoppingPlan(
      { pantry: stock, waste: [], household },
      household,
      today,
    );
    expect(row).toEqual(expect.objectContaining({ needed: 13, buy: 50 }));
  });
});

describe("zero-waste days", () => {
  it("supports logging and undo, and keeps confirmed zero distinct from no log", () => {
    const marked = setClearDay(empty(), today, true)!;
    expect(setClearDay(marked, today, true)?.clear).toEqual([today]);
    expect(wasteWeeks(marked, today, 1)[0]).toEqual({
      start: "2026-02-02",
      days: 1,
      zero: 1,
      missing: 2,
      grams: { unused: 0, cooked: 0, dining: 0 },
    });
    expect(
      wasteWeeks(setClearDay(marked, today, false)!, today, 1)[0],
    ).toMatchObject({ days: 0, zero: 0, missing: 3, grams: null });
  });

  it("rejects zero on a waste day and replaces only today's zero when logging waste", () => {
    const marked = {
      ...empty(),
      clear: ["2026-02-03", today],
      pantry: [buy(today, 60, null)],
    };
    const row = waste(today, "unused", 60);
    expect(space.safeParse({ ...marked, waste: [row] }).success).toBe(false);
    expect(space.safeParse({ ...marked, clear: [today, today] }).success).toBe(
      false,
    );
    const logged = addHouseholdWaste(marked, row)!;
    expect(space.safeParse(logged).success).toBe(true);
    expect(logged.clear).toEqual(["2026-02-03"]);
    expect(setClearDay(logged, today, true)).toBeNull();
    const moved = addHouseholdWaste(marked, row, today)!;
    expect(space.safeParse(moved).success).toBe(true);
    expect(moved.clear).toEqual(["2026-02-03"]);
    expect(moved.pantry[0].done).toBe(today);
  });
});

describe("household weeks", () => {
  it("keeps missing days unobserved and counts dates once", () => {
    const weeks = wasteWeeks(
      {
        clear: ["2026-02-04", "2026-02-06"],
        waste: [
          waste("2026-02-01", "unused", 40),
          waste("2026-02-02", "cooked", 100),
          waste("2026-02-02", "dining", 60),
          waste("2026-02-05", "unused", 500),
        ],
      },
      today,
      3,
    );
    expect(weeks).toEqual([
      {
        start: "2026-02-02",
        days: 2,
        zero: 1,
        missing: 1,
        grams: { unused: 0, cooked: 100, dining: 60 },
      },
      {
        start: "2026-01-26",
        days: 1,
        zero: 0,
        missing: 6,
        grams: { unused: 40, cooked: 0, dining: 0 },
      },
      { start: "2026-01-19", days: 0, zero: 0, missing: 7, grams: null },
    ]);
  });

  it("handles Mondays, Sundays, the end of a month and the new year", () => {
    expect(weekStart("2026-01-01")).toBe("2025-12-29");
    expect(weekStart("2026-02-01")).toBe("2026-01-26");
    expect(weekStart("2026-02-02")).toBe("2026-02-02");
    expect(offsetDate("2024-02-28", 2)).toBe("2024-03-01");
    expect(offsetDate("2026-03-09", -7)).toBe("2026-03-02");
  });

  it("provides five schema-valid simulated weeks relative to today", () => {
    const demo = homeDemo();
    expect(space.safeParse({ ...empty(), ...demo }).success).toBe(true);
    expect(wasteWeeks(demo, day()).every(({ days }) => days > 0)).toBe(true);
    expect(shoppingPlan(demo, demo.household, day())).toHaveLength(2);
  });
});

describe("review regressions", () => {
  it("uses three observed full weeks when the household has yet to log four", () => {
    const stock = ["2026-01-12", "2026-01-19", "2026-01-26"].map((date) =>
      buy(date, 600),
    );
    const partialFirstWeek = buy("2026-01-07", 1000);
    const [row] = shoppingPlan(
      { pantry: [partialFirstWeek, ...stock], waste: [], household },
      household,
      today,
    );
    expect(row).toMatchObject({
      elapsedWeeks: 3,
      records: 3,
      average: 600,
      buy: 600,
    });
  });

  it("keeps 600 g in purchase history when 400 g is discarded and subtracts only the 200 g remaining", () => {
    const history = [
      "2026-01-05",
      "2026-01-12",
      "2026-01-19",
      "2026-01-26",
    ].map((date) => buy(date, 600));
    const batch = buy(today, 600, null);
    const initial = {
      ...empty(),
      pantry: [...history, batch],
      clear: [today],
      household,
    };
    const partial = addHouseholdWaste(
      initial,
      waste(today, "unused", 400),
      batch.id,
    )!;
    expect(partial.clear).toEqual([]);
    expect(partial.pantry.at(-1)).toMatchObject({
      grams: 600,
      left: 200,
      done: null,
    });
    expect(shoppingPlan(partial, household, today)[0]).toMatchObject({
      atHome: 200,
      average: 600,
      buy: 400,
    });
    expect(
      addHouseholdWaste(partial, waste(today, "unused", 201), batch.id),
    ).toBeNull();
    const used = removePantryGrams(partial.pantry.at(-1)!, 150, today)!;
    expect(remainingGrams(used)).toBe(50);
    expect(removePantryGrams(used, 50, today)).toMatchObject({
      grams: 600,
      left: 0,
      done: today,
    });
    expect(space.safeParse(partial).success).toBe(true);
  });

  it("uses only the latest visit per branch and dish within the past 28 days", () => {
    const visit = (
      id: string,
      date: string,
      left: number,
      shop = "Corner Noodles",
    ): Visit => ({
      id,
      date,
      left,
      shop,
      food: "Beef noodles",
      people: 1,
      orders: 1,
      note: "",
    });
    const earlier = visit("previous", "2026-01-08", 25);
    const old = visit("old", "2026-01-07", 60);
    const latest = visit("latest", "2026-01-08", 0);
    const different = visit("different", today, 90, "Other branch");
    expect(recentDining([old], "Corner Noodles", today).recent).toBe(false);
    expect(
      recentDining([different, earlier], "Corner Noodles", today).reminders,
    ).toEqual([earlier]);
    expect(
      recentDining([different, latest, earlier, old], "Corner Noodles", today),
    ).toEqual({ start: "2026-01-08", recent: true, reminders: [] });
  });

  it.each([21, 22, 23, 24, 25, 26, 27])(
    "keeps December %i demo comparisons consistent",
    (date) => {
      vi.useFakeTimers();
      try {
        vi.setSystemTime(new Date(2026, 11, date, 12));
        const demo = homeDemo();
        expect(space.safeParse({ ...empty(), ...demo }).success).toBe(true);
        const currentWeek = demo.waste.filter(
          (row) => row.date >= "2026-12-21",
        );
        expect(currentWeek.map((row) => row.date)).toEqual([
          "2026-12-21",
          ...(date >= 23 ? ["2026-12-23"] : []),
          ...(date >= 25 ? ["2026-12-25"] : []),
        ]);
        const [current, ...prior] = wasteWeeks(demo, day());
        const total = (week: typeof current) =>
          Object.values(week.grams ?? {}).reduce((a, b) => a + b, 0);
        expect(total(current) / current.days).toBeLessThan(
          prior.reduce((sum, week) => sum + total(week), 0) /
            prior.reduce((sum, week) => sum + week.days, 0),
        );
      } finally {
        vi.useRealTimers();
      }
    },
  );
});

describe("household stock conservation", () => {
  const batch = (over: Partial<Pantry> = {}): Pantry => ({
    ...buy(today, 600, null),
    id: "b1",
    ...over,
  });
  const base = (pantry: Pantry[], rows: Waste[] = []) => ({
    ...empty(),
    pantry,
    waste: rows,
  });

  it("offers a general waste entry to take stock out, oldest use-by first", () => {
    const early = batch({ id: "early", useBy: "2026-02-05" });
    const late = batch({ id: "late", useBy: "2026-02-20", grams: 300 });
    const data = base([late, early]);
    const result = addStockWaste(data, {
      ...waste(today, "unused", 700),
      id: "w",
      food: "cabbage",
    })!;
    expect(result.pantry.find((b) => b.id === "early")).toMatchObject({
      left: 0,
      done: today,
    });
    expect(result.pantry.find((b) => b.id === "late")).toMatchObject({
      left: 200,
      done: null,
    });
    expect(result.waste.map((r) => [r.batch ?? null, r.grams]).sort()).toEqual([
      ["early", 600],
      ["late", 100],
    ]);
    expect(space.safeParse(result).success).toBe(true);
  });

  it("keeps the part beyond stock as an unlinked entry", () => {
    const result = addStockWaste(base([batch()]), {
      ...waste(today, "cooked", 800),
      food: "Cabbage",
    })!;
    expect(sum(result.waste.map((r) => r.grams))).toBe(800);
    expect(result.waste.filter((r) => !r.batch)).toHaveLength(1);
    expect(result.pantry[0]).toMatchObject({ left: 0, done: today });
  });

  it("ignores stock bought after the waste date", () => {
    const result = addStockWaste(base([batch()]), {
      ...waste("2026-02-03", "unused", 100),
      food: "Cabbage",
    })!;
    expect(result.pantry[0].left).toBeNull();
    expect(result.waste.every((r) => !r.batch)).toBe(true);
  });

  it("caps a return to stock at what was not discarded", () => {
    let data = base([batch()]);
    data = addHouseholdWaste(
      data,
      { ...waste(today, "unused", 400), id: "a" },
      "b1",
    )!;
    data = addHouseholdWaste(
      data,
      { ...waste(today, "cooked", 200), id: "b" },
      "b1",
    )!;
    const closed = data.pantry[0];
    expect(closed).toMatchObject({ left: 0, done: today });
    expect(discardedGrams(data.waste, "b1")).toBe(600);
    expect(restorePantry(closed, 1, data.waste)).toBeNull();
  });

  it("allows returning only the part that was used", () => {
    let data = base([batch()]);
    data = addHouseholdWaste(
      data,
      { ...waste(today, "unused", 250), id: "a" },
      "b1",
    )!;
    const used = removePantryGrams(data.pantry[0], 350, today)!;
    expect(restorePantry(used, 351, data.waste)).toBeNull();
    expect(restorePantry(used, 350, data.waste)).toMatchObject({
      left: 350,
      done: null,
    });
  });

  it("returns stock when a linked waste entry is deleted on request", () => {
    let data = base([batch()]);
    data = addHouseholdWaste(
      data,
      { ...waste(today, "unused", 400), id: "a" },
      "b1",
    )!;
    const kept = deleteWaste(data, "a", false)!;
    expect(kept.waste).toEqual([]);
    expect(kept.pantry[0].left).toBe(200);
    const back = deleteWaste(data, "a", true)!;
    expect(back.waste).toEqual([]);
    expect(back.pantry[0]).toMatchObject({ left: 600, done: null });
    expect(space.safeParse(back).success).toBe(true);
    expect(deleteWaste(data, "missing", true)).toBeNull();
  });

  it("deletes an unlinked entry without touching stock", () => {
    const data = base([batch()], [waste(today, "unused", 50)]);
    const next = deleteWaste(data, data.waste[0].id, true)!;
    expect(next.waste).toEqual([]);
    expect(next.pantry).toEqual(data.pantry);
  });

  it("rejects purchase corrections that break the balance", () => {
    let data = base([batch()]);
    data = addHouseholdWaste(
      data,
      { ...waste(today, "unused", 400), id: "a" },
      "b1",
    )!;
    const [row] = data.pantry;
    expect(editPantry(row, { grams: 500 }, data.waste)).toBeNull();
    expect(editPantry(row, { left: 201 }, data.waste)).toBeNull();
    expect(editPantry(row, { grams: 700 }, data.waste)).toMatchObject({
      grams: 700,
    });
    expect(editPantry(row, { left: 150 }, data.waste)).toMatchObject({
      left: 150,
    });
  });

  it("keeps purchased = left + used + discarded across random operations", () => {
    const seeds = 150;
    for (let seed = 1; seed <= seeds; seed++) {
      let state = seed * 2654435761;
      const random = (max: number) => {
        state =
          (Math.imul(state ^ (state >>> 15), 2246822507) + 1013904223) >>> 0;
        return state % max;
      };
      let data = base([]);
      const ledger = new Map<string, { used: number }>();
      let n = 0;
      const check = (label: string) => {
        for (const item of data.pantry) {
          const left = remainingGrams(item);
          const discarded = discardedGrams(data.waste, item.id);
          const used = ledger.get(item.id)!.used;
          expect(used, `${label} seed ${seed} used`).toBeGreaterThanOrEqual(0);
          expect(
            left + used + discarded,
            `${label} seed ${seed} ${item.id}`,
          ).toBe(item.grams);
        }
        expect(space.safeParse(data).success).toBe(true);
      };
      for (let step = 0; step < 60; step++) {
        const ids = data.pantry.map((p) => p.id);
        const id = ids[random(ids.length || 1)];
        const item = data.pantry.find((p) => p.id === id);
        const grams = 1 + random(300);
        const op = random(7);
        if (op === 0 || !item) {
          const row = { ...buy(today, 100 + random(500), null), id: "p" + n++ };
          data = { ...data, pantry: [...data.pantry, row] };
          ledger.set(row.id, { used: 0 });
        } else if (op === 1) {
          const next = removePantryGrams(item, grams, today);
          if (next) {
            ledger.get(id)!.used += grams;
            data = {
              ...data,
              pantry: data.pantry.map((p) => (p.id === id ? next : p)),
            };
          } else expect(grams).toBeGreaterThan(remainingGrams(item));
        } else if (op === 2) {
          const next = addHouseholdWaste(
            data,
            { ...waste(today, "unused", grams), id: "w" + n++ },
            id,
          );
          if (next) data = next;
        } else if (op === 3) {
          const before = sum(data.waste.map((r) => r.grams));
          const next = addStockWaste(data, {
            ...waste(today, "cooked", grams),
            id: "g" + n++,
            food: "Cabbage",
          })!;
          for (const p of next.pantry) {
            const was = data.pantry.find((q) => q.id === p.id)!;
            // Taking stock out is a discard, not a use.
            expect(remainingGrams(was) - remainingGrams(p)).toBe(
              discardedGrams(next.waste, p.id) -
                discardedGrams(data.waste, p.id),
            );
          }
          expect(sum(next.waste.map((r) => r.grams))).toBe(before + grams);
          data = next;
        } else if (op === 4) {
          const next = restorePantry(item, grams, data.waste);
          if (next) {
            ledger.get(id)!.used -= grams;
            data = {
              ...data,
              pantry: data.pantry.map((p) => (p.id === id ? next : p)),
            };
          } else if (remainingGrams(item) === 0)
            expect(grams).toBeGreaterThan(ledger.get(id)!.used);
        } else if (op === 5 && data.waste.length) {
          const row = data.waste[random(data.waste.length)];
          const returning = random(2) === 0;
          const owner = data.pantry.find((p) => p.id === row.batch);
          const next = deleteWaste(data, row.id, returning)!;
          if (owner) {
            const nowLeft = remainingGrams(
              next.pantry.find((p) => p.id === owner.id)!,
            );
            const returned = nowLeft - remainingGrams(owner);
            // Anything not returned counts as used so the balance holds.
            ledger.get(owner.id)!.used += row.grams - returned;
          }
          data = next;
        } else if (op === 6) {
          const left = random(item.grams + 100);
          const next = editPantry(item, { left }, data.waste);
          if (next) {
            const gap = remainingGrams(next) - remainingGrams(item);
            ledger.get(id)!.used -= gap;
            data = {
              ...data,
              pantry: data.pantry.map((p) => (p.id === id ? next : p)),
            };
          }
        }
        check("op " + op);
      }
    }
  });
});
describe("stock and waste stay in step", () => {
  const batch: Pantry = { ...buy("2026-01-26", 600, null), id: "b", left: 500 };
  const row = (id: string, grams: number, link?: string): Waste => ({
    ...waste("2026-01-28", "unused", grams),
    id,
    ...(link ? { batch: link } : {}),
  });
  it("says exactly how much a deleted entry puts back", () => {
    const entry = row("w", 100, "b");
    const data = { ...empty(), pantry: [batch], waste: [entry] };
    expect(returnable(data, entry)).toBe(100);
    expect(remainingGrams(deleteWaste(data, "w", true)!.pantry[0])).toBe(600);
    // The purchase was corrected down to 550 g afterwards.
    const less = { ...data, pantry: [{ ...batch, grams: 550 }] };
    expect(returnable(less, entry)).toBe(50);
    expect(remainingGrams(deleteWaste(less, "w", true)!.pantry[0])).toBe(550);
    expect(returnable(data, row("x", 10))).toBe(0);
  });
  it("adds up one entry split over purchases, even after edits", () => {
    const food = "Oolong";
    const stock = [100, 200, 300].map((grams, i) => ({
      ...buy("2026-01-2" + i, grams, null),
      id: "p" + i,
      food,
    }));
    const entry = {
      ...row("9b2f0c1e-7a44-4d0b-8a51-123456789012", 550),
      food,
    };
    const after = addStockWaste({ ...empty(), pantry: stock }, entry);
    expect(after.waste).toHaveLength(3);
    expect(lastPortion(after.waste, "oolong")).toBe(550);
    const [first, ...rest] = after.waste;
    expect(lastPortion(rest, food)).toBe(550 - first.grams);
    const renamed = [{ ...first, food: "Matcha" }, ...rest];
    expect(lastPortion(renamed, "Matcha")).toBe(first.grams);
    expect(lastPortion(renamed, food)).toBe(550 - first.grams);
    // Another entry that day, or a UUID ending in digits, stays separate.
    const other = {
      ...entry,
      id: "1c2f0c1e-7a44-4d0b-8a51-999999999999",
      grams: 40,
    };
    expect(lastPortion([other, ...after.waste], food)).toBe(40);
    expect(lastPortion([], food)).toBeUndefined();
  });
  it("flags older waste that names no purchase", () => {
    expect(unlinkedWaste(batch, [row("w", 100, "b")])).toBe(false);
    expect(unlinkedWaste(batch, [row("w", 100)])).toBe(true);
    expect(
      unlinkedWaste(batch, [{ ...row("w", 100), date: "2026-01-01" }]),
    ).toBe(false);
  });
});
