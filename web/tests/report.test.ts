import { describe, expect, it } from "vitest";
import { totals, votes, type Meal, type Surplus } from "../src/core";
import { dailyWeights, schoolReport } from "../src/report/report";

function lunch(date: string, overrides: Partial<Meal> = {}): Meal {
  return {
    id: date,
    date,
    people: 10,
    event: false,
    short: false,
    action: "",
    pending: false,
    weather: null,
    votes: votes(),
    dishes: [
      {
        name: "Rice",
        prepared: 2000,
        unserved: 300,
        plate: 100,
        price: 25,
        carbon: 2,
      },
    ],
    ...overrides,
  };
}

function surplus(date: string, status: Surplus["status"]): Surplus {
  const close = new Date(date + "T12:00:00").toISOString();
  return {
    id: date + status,
    food: "Rice",
    meal: null,
    grams: 300,
    storage: "hot",
    allergens: [],
    declared: true,
    made: close,
    useBy: close,
    checks: {
      unserved: true,
      temperature: true,
      covered: true,
      labelled: true,
    },
    status,
    partner: status === "collected" ? "partner" : null,
    collected: status === "collected" ? 200 : null,
    people: status === "collected" ? 4 : null,
    closed: status === "open" ? null : close,
  };
}

const end = "2026-03-15";

describe("schoolReport", () => {
  it("uses inclusive calendar dates, excluding tomorrow and separating the prior period", () => {
    const report = schoolReport(
      {
        meals: [
          "2026-01-18",
          "2026-01-19",
          "2026-02-15",
          "2026-02-16",
          "2026-03-15",
          "2026-03-16",
        ].map((date) => lunch(date)),
        surplus: [],
        trials: [],
        readings: [],
      },
      end,
      4,
    );
    expect([report.start, report.end]).toEqual(["2026-02-16", end]);
    expect([report.priorStart, report.priorEnd]).toEqual([
      "2026-01-19",
      "2026-02-15",
    ]);
    expect([report.weighed, report.priorCount]).toEqual([2, 2]);
    expect(report.weekly.map((week) => week.total.people)).toEqual([
      10, 0, 0, 10,
    ]);
    expect(
      schoolReport({ meals: [], surplus: [], trials: [], readings: [] }, end, 8)
        .start,
    ).toBe("2026-01-19");
  });

  it("excludes awaiting lunches and keeps waste, estimated burdens and shortages consistent with totals", () => {
    const ready = [
      lunch("2026-03-05", { people: 40, short: true }),
      lunch("2026-03-12"),
    ];
    const report = schoolReport(
      {
        meals: [...ready, lunch("2026-03-06", { pending: true, short: true })],
        surplus: [],
        trials: [],
        readings: [],
      },
      end,
      4,
    );
    expect([report.weighed, report.pending]).toEqual([2, 1]);
    expect(report.summary).toEqual(totals(ready));
    expect(report.dishes.map((dish) => dish.waste)).toEqual([800]);
    expect(report.weekly.reduce((sum, week) => sum + week.total.waste, 0)).toBe(
      report.summary.waste,
    );
    expect(report.summary.short).toBe(1);
  });

  it("compares only when at least five prior lunches were weighed", () => {
    const prior = [10, 11, 12, 13, 14].map((date) => lunch(`2026-02-${date}`));
    const data = { meals: [...prior], surplus: [], trials: [], readings: [] };
    data.meals[0] = { ...prior[0], pending: true };
    expect(schoolReport(data, end, 4)).toMatchObject({
      priorCount: 4,
      previous: null,
    });
    data.meals[0] = prior[0];
    expect(schoolReport(data, end, 4).previous).toEqual(totals(prior));
  });

  it("compares event and regular days only with three weighed lunches of each", () => {
    const meals = [9, 10, 11, 12, 13, 14].map((d, i) =>
      lunch("2026-03-" + String(d).padStart(2, "0"), {
        event: i < 3,
        people: i < 3 ? 5 : 10,
      }),
    );
    const run = (list: Meal[]) =>
      schoolReport(
        { meals: list, surplus: [], trials: [], readings: [] },
        end,
        4,
      ).kinds;
    expect(run(meals)).toEqual({ events: 3, regular: 3, event: 60, usual: 30 });
    expect(run(meals.slice(1))).toBeNull();
    expect(
      run(meals.map((m, i) => (i === 5 ? { ...m, pending: true } : m))),
    ).toBeNull();
  });

  it("preserves missing factors independently from available ones", () => {
    const meal = lunch(end);
    meal.dishes[0].price = null;
    const { summary } = schoolReport(
      { meals: [meal], surplus: [], trials: [], readings: [] },
      end,
      4,
    );
    expect(summary.price).toBeNull();
    expect(summary.carbon).toBe(0.8);
  });

  it("counts surplus by closing date and uses the actual collected weight", () => {
    const records = [
      surplus("2026-02-15", "collected"),
      {
        ...surplus("2026-02-16", "collected"),
        made: new Date("2026-02-15T10:00:00").toISOString(),
      },
      surplus("2026-03-14", "open"),
      surplus(end, "discarded"),
      surplus("2026-03-16", "discarded"),
    ];
    const report = schoolReport(
      { meals: [], surplus: records, trials: [], readings: [] },
      end,
      4,
    );
    expect(report.handovers).toEqual({
      collected: 200,
      people: 4,
      discarded: 300,
    });
  });
});

describe("dailyWeights", () => {
  const en = (_: string, value: string) => value;
  const data = (meals: Meal[]) => ({
    meals,
    surplus: [],
    trials: [],
    readings: [],
  });

  it("lists the report period oldest first and leaves pending weights blank", () => {
    const heavy = lunch("2026-03-05", { people: 40 });
    heavy.dishes.push({ ...heavy.dishes[0], name: "Soup", plate: 34 });
    const text = dailyWeights(
      data([
        lunch(end, { pending: true }),
        heavy,
        lunch("2026-02-16"),
        lunch("2026-02-15"),
        lunch("2026-03-16"),
      ]),
      end,
      4,
      en,
      false,
    );
    expect(text.split("\n").map((row) => row.split("\t"))).toEqual([
      [
        "Date",
        "Diners",
        "Unserved (kg)",
        "Plate waste (kg)",
        "Total (kg)",
        "Note",
      ],
      ["2026-02-16", "10", "0.3", "0.1", "0.4", ""],
      ["2026-03-05", "40", "0.6", "0.134", "0.734", ""],
      [end, "10", "", "", "", "Awaiting weighing"],
    ]);
  });

  it("marks simulated data on the first line", () => {
    const meals = [lunch(end)];
    expect(dailyWeights(data(meals), end, 4, en, true).split("\n")[0]).toBe(
      "Simulated data",
    );
    const scale = {
      ...data(meals),
      readings: [
        {
          id: "r",
          meal: end,
          dish: "Rice",
          at: "2026-03-15T04:00:00.000Z",
          grams: 100,
          kind: "plate" as const,
          source: "simulated" as const,
        },
      ],
    };
    expect(dailyWeights(scale, end, 4, en, false).split("\n")[0]).toBe(
      "Simulated data",
    );
  });
});
