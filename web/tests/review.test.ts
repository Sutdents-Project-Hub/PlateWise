import { test, expect } from "vitest";
import { demo, space, day, type Meal, type Trial } from "../src/core";
import {
  findings,
  assess,
  interval,
  reviewDemo,
  freezeTrials,
  controls,
  controlGroups,
  detection,
} from "../src/review/findings";

const meals = demo().meals;
const trial = reviewDemo().trials[0];
const plan: Trial = {
  ...trial,
  included: undefined,
  controls: undefined,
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
  expect(assess(x, { ...plan, action: "pw:event:test" })).toMatchObject({
    count: 7,
    unmarked: 1,
    other: 0,
    pending: 1,
    omitted: 1,
  });
});
test("controls fixed at registration ignore backfills but follow weight corrections", () => {
  const registered = {
    ...plan,
    controls: controls(rows, plan).map((m) => m.id),
  };
  expect(registered.controls).toHaveLength(14);
  const first = assess(rows, registered).result!;
  const late = Array.from({ length: 3 }, (_, i) => ({
    ...rows[10],
    id: "late" + i,
    date: new Date(Date.parse(plan.start) - 1 - i).toISOString().slice(0, 10),
    dishes: rows[10].dishes.map((d) => ({ ...d, plate: 0, unserved: 0 })),
  }));
  const after = assess([...rows, ...late], registered).result!;
  expect(after.before.map((m) => m.id)).toEqual(first.before.map((m) => m.id));
  expect(after.estimate).toEqual(first.estimate);
  // Registrations saved before this field existed keep the rolling window.
  expect(
    assess([...rows, ...late], plan).result!.before.map((m) => m.id),
  ).toContain("late0");
  const corrected = rows.map((m) =>
    m.id === registered.controls[0] ? { ...m, people: m.people * 2 } : m,
  );
  expect(assess(corrected, registered).result!.estimate!.baseline).toBeLessThan(
    first.estimate!.baseline,
  );
  const retagged = rows.map((m) =>
    m.id === registered.controls[0] ? { ...m, action: "Other" } : m,
  );
  expect(assess(retagged, registered).lost).toBe(1);
  expect(assess(rows, registered).lost).toBe(0);
});
test("lists every lunch left out of the trial period and counts event days only", () => {
  const x = rows.map((m, i) => ({
    ...m,
    action: i === 1 ? "Other" : i === 2 ? "" : m.action,
    pending: i === 3,
    event: i !== 2,
  }));
  expect(assess(x, plan)).toMatchObject({
    count: 7,
    unmarked: 1,
    other: 1,
    pending: 1,
    omitted: 0,
  });
  const event = x.map((m) =>
    m.action === plan.action ? { ...m, action: "pw:event:test" } : m,
  );
  expect(assess(event, { ...plan, action: "pw:event:test" })).toMatchObject({
    unmarked: 0,
    other: 1,
    pending: 1,
  });
  // Weighed after the trial filled up, so it stays visible as left out.
  const included = rows
    .slice(0, 10)
    .filter((_, i) => i !== 4)
    .map((m) => m.id);
  expect(assess(rows, { ...plan, lunches: 9, included }).omitted).toBe(1);
});
test("leaves out only groups that cannot be compared and needs 80% of the trial", () => {
  const soup = { ...rows[0].dishes[0], name: "Soup", plate: 90000 };
  const add = (n: number) =>
    rows.map((m, i) => (i < n ? { ...m, dishes: [...m.dishes, soup] } : m));
  const one = assess(add(1), plan).result!;
  expect(one.used).toHaveLength(9);
  expect(one.after).toHaveLength(10);
  expect(assess(add(1), plan).skipped).toEqual([
    { meal: expect.objectContaining({ id: rows[0].id }), reason: "before" },
  ]);
  expect(one.estimate).toEqual(interval(rows.slice(10), add(1).slice(1, 10)));
  expect(assess(add(2), plan).result!.estimate).not.toBeNull();
  expect(assess(add(3), plan).result!).toMatchObject({
    estimate: null,
    verdict: "insufficient",
    reached: null,
  });
  // A shortage at a lunch left out still blocks a favorable verdict.
  const low = add(1).map((m, i) =>
    i < 10
      ? {
          ...m,
          short: i === 0,
          dishes: m.dishes.map((d) => ({ ...d, plate: 0, unserved: 0 })),
        }
      : m,
  );
  expect(assess(low, plan).result!.verdict).toBe("shortage");
});
test("warns during the trial which lunches cannot be compared", () => {
  const x = rows.slice(5).map((m, i) => ({
    ...m,
    event: i === 1,
    dishes: i < 2 ? m.dishes.slice(0, 1) : m.dishes,
  }));
  x[20 - 5].dishes = x[19 - 5].dishes = x[0].dishes;
  const r = assess(x, plan);
  expect(r.result).toBeUndefined();
  expect(r.skipped.map((s) => [s.meal.id, s.reason])).toEqual([
    [x[1].id, "before"],
    [x[0].id, "after"],
  ]);
  expect(r.reachable).toBe(true);
  const blocked = rows.slice(5).map((m, i) => ({ ...m, event: i < 3 }));
  expect(assess(blocked, plan).reachable).toBe(false);
});
test("detection range follows the controls and stays blank when they are too few", () => {
  // Per-lunch waste with a coefficient of variation near 18%.
  const level = [0, 1.5, -1.5, 1, -1, 0.5, -0.5];
  const lunches = (n: number, menus = 1) =>
    Array.from({ length: n }, (_, i) => ({
      ...rows[i],
      people: 100,
      dishes: [
        {
          ...rows[0].dishes[0],
          name: "Menu " + (i % menus),
          plate: Math.round(12000 + 2136 * level[Math.floor(i / menus) % 7]),
          unserved: 0,
        },
      ],
    }));
  const one = detection(controlGroups(lunches(14)), 10)!;
  expect(one).toHaveLength(2);
  expect(one[0][0]).toBeLessThan(0.27);
  expect(one[0][1]).toBeGreaterThan(0.27);
  expect(one[1][0]).toBeLessThan(0.81);
  expect(one[1][1]).toBeGreaterThan(0.81);
  const mixed = detection(controlGroups(lunches(14, 2)), 10);
  expect(mixed).not.toBeNull();
  expect(mixed).not.toEqual(one);
  expect(detection(controlGroups(lunches(6, 2)), 10)).toBeNull();
  expect(detection([], 10)).toBeNull();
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
// Each day is [menu, event]. Trials start only after a review finds a pattern.
type Day = [number, boolean];
const layouts: Record<string, (u: () => number) => Day[]> = {
  "one menu": () => Array.from({ length: 38 }, () => [0, false]),
  "two menus alternating": () =>
    Array.from({ length: 38 }, (_, i) => [i % 2, false]),
  "two menus in weekly blocks": () =>
    Array.from({ length: 38 }, (_, i) => [Math.floor((i + 4) / 7) % 2, false]),
  "two menus with events": () =>
    Array.from({ length: 38 }, (_, i) => [i % 2, i % 5 === 2 || i % 5 === 3]),
  "one unmatched lunch": () =>
    Array.from({ length: 38 }, (_, i) => [i === 32 ? 3 : 0, false]),
  "two unmatched lunches": () =>
    Array.from({ length: 38 }, (_, i) => [
      i === 30 ? 2 : i === 35 ? 3 : 0,
      false,
    ]),
  "event-only trial": () =>
    Array.from({ length: 38 }, (_, i) => [
      0,
      i >= 28 || i % 5 === 2 || i % 5 === 3,
    ]),
  "random menus and events": (u) =>
    Array.from({ length: 38 }, () => [u() < 0.25 ? 1 : 0, u() < 0.15]),
};
test
  .runIf(import.meta.env.VITE_REVIEW_SIM)
  .each(
    Object.entries(layouts).flatMap(([name, layout]) =>
      [0, 0.2, 0.5].map((rho) => ({ name, rho, layout })),
    ),
  )(
  "operating characteristics at correlation $rho: $name",
  ({ name, rho, layout }) => {
    let seed = 9476;
    const u = () => {
      // mulberry32
      seed = (seed + 0x6d2b79f5) | 0;
      let z = Math.imul(seed ^ (seed >>> 15), seed | 1);
      z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
      return (((z ^ (z >>> 14)) >>> 0) + 0.5) / 2 ** 32;
    };
    const normal = () =>
      Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
    const event = name === "event-only trial";
    // Event findings are rare here, so that layout uses fewer trials.
    const goal =
      Number(import.meta.env.VITE_REVIEW_TRIALS ?? 3000) / (event ? 3 : 1);
    const action = event ? "pw:event:sim" : "sim";
    let triggered = 0,
      concluded = 0,
      partial = 0,
      partialLower = 0;
    const lower = [0, 0, 0];
    while (triggered < goal) {
      const state = Array.from({ length: 11 }, normal);
      const x: Meal[] = layout(u).map(([menu, special], i) => {
        for (let j = 0; j < 11; j++)
          state[j] = rho * state[j] + Math.sqrt(1 - rho * rho) * normal();
        // Alternate dishes differ in level. Events do not change waste.
        const grams = (j: number, level: number) =>
          Math.max(0, Math.round(100 * (level + 5 * state[j] + 2 * state[10])));
        const names = ["Rice", "Cabbage", "Main " + (menu % 2), "Egg"];
        if (menu > 1) names.push("Extra " + menu);
        return {
          ...rows[0],
          id: "s" + i,
          date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
          event: special,
          action: i < 28 ? "" : action,
          dishes: names.map((name, j) => ({
            ...rows[0].dishes[0],
            name,
            plate: grams(2 * j, menu === 1 && j === 2 ? 22 : 15),
            unserved: grams(2 * j + 1, 15),
          })),
        };
      });
      const found = findings(x.slice(0, 28));
      if (!(event ? found.some((f) => f.kind === "event") : found.length))
        continue;
      triggered++;
      const registered = { ...plan, action, start: x[28].date };
      registered.controls = controls(x, registered).map((m) => m.id);
      for (const [i, cut] of [0, 0.1, 0.2].entries()) {
        const treated = x.map((m) =>
          !m.action
            ? m
            : {
                ...m,
                dishes: m.dishes.map((d) => ({
                  ...d,
                  plate: Math.round(d.plate * (1 - cut)),
                  unserved: Math.round(d.unserved * (1 - cut)),
                })),
              },
        );
        const { result } = assess(treated, registered);
        const hit = result!.verdict === "lower";
        if (hit) lower[i]++;
        if (i || !result!.estimate) continue;
        concluded++;
        if (result!.used.length < 10) {
          partial++;
          if (hit) partialLower++;
        }
      }
    }
    const percent = (a: number, b: number) =>
      b ? ((100 * a) / b).toFixed(2) + "%" : "-";
    console.log(
      [
        name,
        "rho " + rho,
        "triggered " + triggered,
        "concluded " + percent(concluded, triggered),
        "false lower " + percent(lower[0], concluded),
        "with exclusions " + percent(partialLower, partial) + " of " + partial,
        "10% " + percent(lower[1], concluded),
        "20% " + percent(lower[2], concluded),
      ].join(" | "),
    );
    // An event-only trial draws its controls from the days that raised the
    // finding, so its false rate is reported but not bounded here.
    if (!rho && !event) expect(lower[0] / concluded).toBeLessThan(0.035);
  },
  900000,
);

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Proposal, Trial as TrialCard } from "../src/Trial";
const props = {
  t: (_: string, en: string) => en,
  simulated: true,
  save: () => false,
  add: () => {},
  data: { ...demo(), ...reviewDemo() },
};
test("registration avoids unsupported power figures for six event controls", () => {
  const html = renderToStaticMarkup(
    createElement(Proposal, {
      ...props,
      items: findings(meals),
      cutoff: day(),
    }),
  );
  expect(html).not.toContain("81%");
  expect(html).toContain("Too few controls");
});
test("explain false alarms when neighboring lunches are correlated", () => {
  const html = renderToStaticMarkup(createElement(TrialCard, props));
  expect(html).toContain("false alarms");
  expect(html).toContain("80%");
});
test("rounding dust neither proves nor hides a change", () => {
  const set = (after: number) => {
    const all = rows.map((m, i) => ({
      ...m,
      id: "dust" + i,
      people: i % 2 ? 70 : 110,
      short: false,
      action: i < 10 ? plan.action : "",
      date: day(-i),
    }));
    return all.map((m, i) => ({
      ...m,
      dishes: [
        {
          ...m.dishes[0],
          prepared: 100000,
          plate: 0,
          unserved: (i < 10 ? after : 1011) * (m.people / 10),
        },
      ],
    }));
  };
  const dusty = { ...plan, start: day(-9), created: day(-10), target: 10 };
  const same = assess(set(1011), dusty).result!;
  expect(same.estimate?.difference).toBe(0);
  expect(same.verdict).toBe("unclear");
  expect(same.reached).toBe(false);
  const cut = assess(set(909.9), dusty).result!;
  expect(cut.reached).toBe(true);
  expect(assess(set(910.9), dusty).result?.reached).toBe(false);
  expect(detection([set(1011).slice(10)], 10)).toBeNull();
});
