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
  homeDemo,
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
): Pantry => ({ id: bought, food: "Cabbage", bought, grams, done, useBy });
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
        buy: 480,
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
    expect({ grams, deduction }).toEqual({ grams: 540, deduction: 0 });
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
    ).toBe(540);
  });

  it("scales by people and meals before applying a 25% cap and subtracting stock", () => {
    const data = { pantry, waste: [], household };
    // 600 × (3 × 12) / (4 × 10) - 60 = 480.
    expect(shoppingPlan(data, { people: 3, meals: 12 }, today)[0].buy).toBe(
      480,
    );
    // Double the exposure would give 1,200; cap at 750 and then subtract 60.
    expect(shoppingPlan(data, { people: 4, meals: 20 }, today)[0].buy).toBe(
      690,
    );
    // A quarter of the exposure would give 150; floor at 450 and then subtract 60.
    expect(shoppingPlan(data, { people: 2, meals: 5 }, today)[0].buy).toBe(390);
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

describe("household weeks", () => {
  it("keeps missing days unobserved and counts dates once", () => {
    const weeks = wasteWeeks(
      [
        waste("2026-02-01", "unused", 40),
        waste("2026-02-02", "cooked", 100),
        waste("2026-02-02", "dining", 60),
        waste("2026-02-05", "unused", 500),
      ],
      today,
      3,
    );
    expect(weeks).toEqual([
      {
        start: "2026-02-02",
        days: 1,
        grams: { unused: 0, cooked: 100, dining: 60 },
      },
      {
        start: "2026-01-26",
        days: 1,
        grams: { unused: 40, cooked: 0, dining: 0 },
      },
      { start: "2026-01-19", days: 0, grams: null },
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
    expect(wasteWeeks(demo.waste, day()).every(({ days }) => days > 0)).toBe(
      true,
    );
    expect(shoppingPlan(demo, demo.household, day())).toHaveLength(2);
  });
});
