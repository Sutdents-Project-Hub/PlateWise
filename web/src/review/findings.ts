import {
  compare,
  day,
  key,
  ordered,
  sum,
  totals,
  type Meal,
  type Trial,
  type Space,
} from "../core";

function random() {
  let state = 4316;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
function median(values: number[]) {
  const x = [...values].sort((a, b) => a - b);
  return (x[Math.floor((x.length - 1) / 2)] + x[Math.floor(x.length / 2)]) / 2;
}

type Observation = { date: string; people: number; grams: number };
const rate = (x: Observation) => x.grams / x.people;
type Candidate = {
  kind: "plate" | "unserved" | "event";
  dish: string | null;
  recent: Observation[];
  baseline: Observation[];
};

// One-sided permutation test of rank sums, with midranks for ties.
// Stop once even zero additional exceedances cannot pass Bonferroni.
function passes(a: number[], b: number[], tests: number) {
  const all = a.concat(b);
  const ranks = all.map((x) =>
    sum(all.map((y) => Number(y < x) * 2 + Number(y === x))),
  );
  const observed = sum(ranks.slice(0, a.length));
  const rng = random();
  const draws = Math.max(4999, tests * 100 - 1);
  let hits = 1;
  for (let i = 0; i < draws; i++) {
    let score = 0;
    const pool = ranks.slice();
    for (let j = 0; j < a.length; j++) {
      const k = j + Math.floor(rng() * (pool.length - j));
      score += pool[k];
      pool[k] = pool[j];
    }
    if (score >= observed && ++hits * tests > 0.05 * (draws + 1)) return false;
  }
  return true;
}

export function findings(meals: Meal[], n = 7) {
  const rows = ordered(meals);
  const candidates: Candidate[] = [];
  const dishes = new Map<string, string>();
  for (const m of rows.slice(0, n))
    for (const d of m.dishes) dishes.set(key(d.name), d.name);
  for (const [id, dish] of dishes) {
    for (const kind of ["plate", "unserved"] as const) {
      const collect = (group: Meal[]) =>
        group.flatMap(({ date, people, dishes }) => {
          const d = dishes.find((r) => key(r.name) === id);
          return d ? [{ date, people, grams: d[kind] }] : [];
        });
      candidates.push({
        kind,
        dish,
        recent: collect(rows.slice(0, n)),
        baseline: collect(rows.slice(n, 2 * n)),
      });
    }
  }
  // Event days are sparse. Include historical context only if an event
  // occurred in the selected period. Show the actual dates for both groups.
  if (rows.slice(0, n).some((m) => m.event)) {
    const collect = (event: boolean) =>
      rows
        .slice(0, Math.max(28, 2 * n))
        .filter((m) => m.event === event)
        .map((m) => ({
          date: m.date,
          people: m.people,
          grams: totals([m]).unserved,
        }));
    candidates.push({
      kind: "event",
      dish: null,
      recent: collect(true),
      baseline: collect(false),
    });
  }
  const eligible = candidates.filter(
    (c) => Math.min(c.recent.length, c.baseline.length) >= 5,
  );
  return eligible
    .flatMap((c) => {
      const a = c.recent.map(rate),
        b = c.baseline.map(rate);
      const current = median(a),
        previous = median(b);
      const consistency = a.filter((x) => x > previous).length / a.length;
      if (
        current - previous < 3 ||
        consistency < 0.7 ||
        !passes(a, b, eligible.length)
      )
        return [];
      const grams = sum(c.recent.map((x) => x.grams));
      const excess = Math.min(
        grams,
        (current - previous) * sum(c.recent.map((x) => x.people)),
      );
      return [
        {
          ...c,
          current,
          previous,
          grams,
          excess,
          strong: Math.min(a.length, b.length) >= 7 && consistency >= 0.85,
          cause:
            c.kind !== "plate" || rows.some((m) => m.short)
              ? ("supply" as const)
              : ("portion" as const),
        },
      ];
    })
    .sort((a, b) => b.excess - a.excess)
    .slice(0, 3);
}
export type Finding = ReturnType<typeof findings>[number];

export function reviewDemo(): Pick<Space, "trials"> {
  return {
    trials: [
      {
        id: "portion-demo",
        action: "Portion options",
        dish: null,
        cause: "portion",
        start: day(-6),
        created: day(-7),
        lunches: 7,
        target: 10,
        closed: null,
        note: "",
      },
    ],
  };
}

// Resample whole matched pairs. Recompute both ratios so the estimate
// and interval use the same attendance weighting as the overview.
export function interval(before: Meal[], after: Meal[]) {
  const rng = random();
  const pairs = before.map((m, i) => [totals([m]), totals([after[i]])]);
  const draws = Array.from({ length: 4000 }, () => {
    let a = 0,
      b = 0,
      x = 0,
      y = 0;
    for (let j = 0; j < pairs.length; j++) {
      const [u, v] = pairs[Math.floor(rng() * pairs.length)];
      a += u.waste;
      b += v.waste;
      x += u.people;
      y += v.people;
    }
    return b / y - a / x;
  }).sort((a, b) => a - b);
  return [draws[99], draws[3899]];
}

export function assess(meals: Meal[], trial: Trial) {
  const logged = ordered(
    meals.filter(
      (m) =>
        key(m.action) === key(trial.action) &&
        m.date >= trial.start &&
        (!trial.closed || m.date <= trial.closed),
    ),
  )
    .reverse()
    .slice(0, trial.lunches);
  const count = logged.length;
  if (count < trial.lunches) return { count };
  const pairs = compare(
    [...meals.filter((m) => !m.action && m.date < trial.start), ...logged],
    trial.action,
  );
  const a = totals(pairs.before),
    b = totals(pairs.after);
  const bounds =
    pairs.after.length >= 3 ? interval(pairs.before, pairs.after) : null;
  const reached =
    bounds && a.per > 0 ? b.per * 100 <= a.per * (100 - trial.target) : null;
  const verdict: "insufficient" | "worse" | "worked" | "unclear" =
    !bounds || pairs.skipped
      ? "insufficient"
      : b.short > a.short || bounds[0] > 0
        ? "worse"
        : bounds[1] < 0 && !b.short
          ? "worked"
          : "unclear";
  return {
    count,
    result: {
      ...pairs,
      bounds,
      reached: pairs.skipped ? null : reached,
      verdict,
    },
  };
}
