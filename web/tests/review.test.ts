import { test, expect } from "vitest";
import { demo, space, day, type Meal } from "../src/core";
import {
  findings,
  assess,
  interval,
  reviewDemo,
  freezeTrials,
  controls,
} from "../src/review/findings";

const meals = demo().meals;
const trial = reviewDemo().trials[0];
const plan = {
  ...trial,
  included: undefined,
  closed: null,
  start: meals[9].date,
  created: meals[10].date,
};
const rows = meals.slice(0, 24).map((m, i) => ({
  ...m,
  event: false,
  people: 100,
  action: i < 10 ? plan.action : "",
  dishes: meals[0].dishes,
}));
function noise(seed: number) {
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * 30) * 100;
  };
  return rows.map((m) => ({
    ...m,
    dishes: m.dishes.map((d) => ({
      ...d,
      plate: random(),
      unserved: random(),
    })),
  }));
}
test("finds and ranks planted changes, limits shortage guard to the review period", () => {
  const x = noise(13);
  for (const m of x.slice(0, 7)) {
    m.dishes[0].plate += 8000;
    m.dishes[1].unserved += 4000;
  }
  x[14].short = true;
  const f = findings(x);
  expect(f[0]).toMatchObject({
    dish: "Rice",
    kind: "plate",
    cause: "portion",
    strong: true,
  });
  expect(f[1].kind).toBe("unserved");
  x[0].short = true;
  expect(findings(x).some((r) => r.cause === "portion")).toBe(false);
  expect(findings(x.slice(0, 11))).toEqual([]);
  expect(findings(x.map((m, i) => ({ ...m, pending: i < 7 })))).toEqual(
    findings(x.slice(7)),
  );
});
test("demo rotates school menus and has a completed trial and usable event controls", () => {
  expect(meals[0].date).toBe(day());
  expect(
    meals.slice(1).every((m) => ![0, 6].includes(new Date(m.date).getUTCDay())),
  ).toBe(true);
  expect(new Set(meals.map((m) => m.dishes[2].name)).size).toBe(2);
  for (let i = 0; i <= 6; i++)
    expect(findings(meals.slice(i))[0].kind).toBe("event");
  expect(
    controls(meals, { ...plan, start: day(1), action: "pw:event:test" }).length,
  ).toBeGreaterThanOrEqual(4);
  expect(space.safeParse({ ...demo(), ...reviewDemo() }).success).toBe(true);
  const eventPlan = { ...plan, action: "pw:event:test", start: day(1) };
  const future = Array.from({ length: 10 }, (_, i) => ({
    ...meals[2 + (i % 2)],
    event: true,
    id: "next" + i,
    date: day(i + 1),
    action: eventPlan.action,
  }));
  expect(
    assess([...future, ...meals], eventPlan).result?.estimate,
  ).not.toBeNull();
  expect(assess([...future, ...meals], eventPlan).result?.before).toHaveLength(
    6,
  );
  console.log("Demo", assess(meals, trial).result?.estimate);
  expect(assess(meals, trial).result?.verdict).toBe("lower");
  expect(
    assess(
      meals.map((m) => ({ ...m, short: !!m.action })),
      trial,
    ).result?.verdict,
  ).toBe("shortage");
  expect(
    assess(
      meals.filter((m) => m.action),
      trial,
    ).result?.verdict,
  ).toBe("insufficient");
});
test("pending lunches, other actions, non-event days and out-of-period lunches cannot finish a trial", () => {
  expect(assess(rows, { ...plan, start: rows[5].date }).count).toBe(6);
  expect(assess(rows, { ...plan, closed: rows[2].date }).count).toBe(8);
  expect(assess(rows, { ...plan, action: "other" }).count).toBe(0);
  const x = rows.map((m, i) => ({
    ...m,
    event: i !== 1,
    action: i === 2 ? "" : "pw:event:test",
    pending: i === 3,
  }));
  expect(assess(x, { ...plan, action: "pw:event:test" })).toEqual({
    count: 7,
    unmarked: 1,
  });
});
test("freeze only completed trials, preserve IDs after backfill and recompute corrected weights", () => {
  const data = { ...demo(), meals: rows, trials: [plan] };
  const pending = {
    ...data,
    meals: rows.map((m, i) => ({ ...m, pending: i === 0 })),
  };
  expect(freezeTrials(pending)).toBe(pending);
  const frozen = freezeTrials(data);
  expect(frozen.trials[0].included).toEqual(
    rows
      .slice(0, 10)
      .reverse()
      .map((m) => m.id),
  );
  expect(data.trials[0].included).toBeUndefined();
  expect(freezeTrials(frozen)).toBe(frozen);
  const gap = rows.findIndex(
    (m, i) =>
      i < 9 && Date.parse(m.date) - Date.parse(rows[i + 1].date) > 86400000,
  );
  const backfill = {
    ...rows[gap],
    id: "late",
    date: new Date(Date.parse(rows[gap].date) - 86400000)
      .toISOString()
      .slice(0, 10),
  };
  const updated = { ...frozen, meals: [backfill, ...rows] };
  expect(space.safeParse(updated).success).toBe(true);
  expect(freezeTrials(updated)).toBe(updated);
  expect(assess(updated.meals, frozen.trials[0]).result?.after).not.toContain(
    backfill,
  );
  expect(assess(pending.meals, frozen.trials[0]).result).toBeUndefined();
  const corrected = rows.map((m, i) =>
    i ? m : { ...m, dishes: m.dishes.map((d) => ({ ...d, plate: 0 })) },
  );
  expect(
    assess(corrected, frozen.trials[0]).result?.estimate?.difference,
  ).toBeLessThan(0);
  for (const included of [["x", "x"], rows.slice(0, 11).map((m) => m.id)])
    expect(
      space.safeParse({ ...data, trials: [{ ...plan, included }] }).success,
    ).toBe(false);
});
test("Welch interval with unit sample variances and df 4", () => {
  const row = (plate: number): Meal => ({
    ...rows[0],
    people: 1,
    dishes: [{ ...rows[0].dishes[0], plate, unserved: 0 }],
  });
  const estimate = interval([3, 4, 5].map(row), [1, 2, 3].map(row))!;
  expect(estimate.bounds[0]).toBeCloseTo(-2 - 2.77645 * Math.sqrt(2 / 3), 3);
  expect(estimate.bounds[1]).toBeCloseTo(-2 + 2.77645 * Math.sqrt(2 / 3), 3);
  expect(interval([row(3)], [row(2), row(2)])).toBeNull();
});
test("menu mix cannot manufacture a change", () => {
  const a = rows[0],
    b = { ...a, dishes: a.dishes.slice(0, 1) };
  expect(
    interval([a, a, a, a, b, b], [a, a, b, b, b, b])?.difference,
  ).toBeCloseTo(0);
  expect(assess(rows, plan).result?.reached).toBe(false);
  expect(
    assess(
      rows.map((m) => ({
        ...m,
        dishes: m.dishes.map((d) => ({ ...d, plate: 0, unserved: 0 })),
      })),
      plan,
    ).result?.reached,
  ).toBeNull();
});
test("family-wise false finding rate under independent noise", () => {
  let hits = 0;
  for (let i = 1; i <= 500; i++) if (findings(noise(i * 7919)).length) hits++;
  console.log("Noise reviews with findings:", hits, "/ 500");
  expect(hits).toBeLessThanOrEqual(25);
});

// Run with VITE_REVIEW_SIM=1 pnpm test tests/review.test.ts --disableConsoleIntercept
test.runIf(import.meta.env.VITE_REVIEW_SIM)(
  "selection-conditioned operating characteristics",
  () => {
    for (const rho of [0, 0.2, 0.5]) {
      let seed = 9476;
      const u = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return (seed + 0.5) / 2 ** 32;
      };
      const normal = () =>
        Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
      let triggered = 0;
      const lower = [0, 0, 0];
      for (let rep = 0; rep < 30000; rep++) {
        const state = Array.from({ length: 9 }, normal);
        const x = rows
          .slice()
          .reverse()
          .map((m) => {
            for (let j = 0; j < 9; j++)
              state[j] = rho * state[j] + Math.sqrt(1 - rho * rho) * normal();
            const grams = (j: number) =>
              Math.max(0, Math.round(100 * (15 + 5 * state[j] + 2 * state[8])));
            return {
              ...m,
              dishes: m.dishes.map((d, j) => ({
                ...d,
                plate: grams(2 * j),
                unserved: grams(2 * j + 1),
              })),
            };
          });
        if (!findings(x.slice(0, 14)).length) continue;
        triggered++;
        for (const [i, reduction] of [0, 0.1, 0.2].entries()) {
          const treated = x.map((m) =>
            !m.action
              ? m
              : {
                  ...m,
                  dishes: m.dishes.map((d) => ({
                    ...d,
                    plate: Math.round(d.plate * (1 - reduction)),
                    unserved: Math.round(d.unserved * (1 - reduction)),
                  })),
                },
          );
          if (assess(treated, plan).result?.verdict === "lower") lower[i]++;
        }
      }
      console.log({
        rho,
        triggered,
        lower,
        rates: lower.map((v) => v / triggered),
      });
      if (!rho) expect(lower[0] / triggered).toBeLessThan(0.05);
    }
  },
  180000,
);
