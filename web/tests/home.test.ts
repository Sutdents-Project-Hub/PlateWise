import { describe, expect, it } from "vitest";
import {
  day,
  empty,
  space,
  type Cause,
  type Pantry,
  type Waste,
} from "../src/core";
import {
  addHouseholdWaste,
  homeDemo,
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
    // 1,800 / 3 buying weeks = 600 g. 180 / 3 = 60 g discarded.
    // 600 - 60 unused - 60 currently on hand = 480 g.
    expect(
      shoppingPlan({ pantry, waste: rows, household }, household, today),
    ).toEqual([
      expect.objectContaining({
        records: 3,
        weeks: 3,
        average: 600,
        unused: 180,
        unusedDays: 2,
        deduction: 60,
        atHome: 60,
        needed: 480,
        buy: 500,
      }),
    ]);
  });

  it("uses cooked and dining records only for their respective reminders", () => {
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
    expect({ grams, deduction }).toEqual({ grams: 500, deduction: 0 });
    expect(portionReminders(rows, today)).toEqual([
      { cause: "cooked", food: "cabbage", days: 2, grams: 220, reduce: 55 },
      { cause: "dining", food: "cabbage", days: 2, grams: 150, reduce: 37 },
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
    ).toBe(500);
  });

  it("scales by people and meals before applying a 25% cap and subtracting stock", () => {
    const data = { pantry, waste: [], household };
    // 600 × (3 × 12) / (4 × 10) - 60 = 480.
    expect(shoppingPlan(data, { people: 3, meals: 12 }, today)[0].buy).toBe(
      500,
    );
    // Double the exposure would give 1,200; cap at 750 and then subtract 60.
    expect(shoppingPlan(data, { people: 4, meals: 20 }, today)[0].buy).toBe(
      700,
    );
    // A quarter of the exposure would give 150; floor at 450 and then subtract 60.
    expect(shoppingPlan(data, { people: 2, meals: 5 }, today)[0].buy).toBe(400);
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
    ).toEqual(expect.objectContaining({ atHome: 600, average: 600, buy: 0 }));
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
    const stock = [...pantry.slice(0, 3), buy(today, 587, null)];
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
    const logged = addHouseholdWaste(marked, row);
    expect(space.safeParse(logged).success).toBe(true);
    expect(logged.clear).toEqual(["2026-02-03"]);
    expect(setClearDay(logged, today, true)).toBeNull();
    const moved = addHouseholdWaste(marked, row, today);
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
