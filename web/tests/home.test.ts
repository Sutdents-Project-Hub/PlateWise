import { describe, expect, it, vi } from "vitest";
import {
  day,
  empty,
  space,
  type Cause,
  type Pantry,
  type Visit,
  type Waste,
} from "../src/core";
import {
  addHouseholdWaste,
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
