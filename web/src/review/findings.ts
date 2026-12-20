import {
  weighed,
  demo,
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
  const rows = ordered(weighed(meals));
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
            c.kind !== "plate" || rows.slice(0, 2 * n).some((m) => m.short)
              ? ("supply" as const)
              : ("portion" as const),
        },
      ];
    })
    .sort((a, b) => b.excess - a.excess)
    .slice(0, 3);
}
export type Finding = ReturnType<typeof findings>[number];

export function controlGroups(rows: Meal[]) {
  const groups = new Map<string, Meal[]>();
  for (const m of rows) {
    const id = stratum(m);
    const group = groups.get(id) ?? [];
    group.push(m);
    groups.set(id, group);
  }
  return Array.from(groups.values()).filter((group) => group.length >= 2);
}
export function reviewDemo(): Pick<Space, "trials"> {
  const meals = demo().meals;
  return {
    trials: [
      {
        id: "portion-demo",
        action: "Portion options",
        dish: null,
        cause: "portion",
        start: meals[23].date,
        created: meals[24].date,
        lunches: 10,
        target: 10,
        closed: meals[14].date,
        note: "",
        included: meals
          .filter((m) => m.action)
          .reverse()
          .map((m) => m.id),
        controls: meals.slice(24, 38).map((m) => m.id),
      },
    ],
  };
}

export function eventOnly(plan: Pick<Trial, "action">) {
  return (
    plan.action.startsWith("pw:event:") ||
    /^(Recheck attendance before event-day prep|活動日備餐前再確認人數) · /.test(
      plan.action,
    )
  );
}
function eligibleMeal(m: Meal, plan: Pick<Trial, "dish" | "action">) {
  return (
    (!eventOnly(plan) || m.event) &&
    (!plan.dish || m.dishes.some((d) => key(d.name) === key(plan.dish!)))
  );
}
const stratum = (m: Meal) =>
  JSON.stringify([m.event, m.dishes.map((d) => key(d.name)).sort()]);
// Registered trials keep their comparison lunches. Older registrations
// have no saved list and look back over the 14 lunches before the start.
export function controls(
  meals: Meal[],
  plan: Pick<Trial, "dish" | "action" | "start" | "controls">,
) {
  const prior = ordered(weighed(meals).filter((m) => m.date < plan.start));
  return (
    plan.controls
      ? prior.filter((m) => plan.controls!.includes(m.id))
      : prior.slice(0, 14)
  ).filter((m) => !m.action && eligibleMeal(m, plan));
}
function progress(meals: Meal[], plan: Trial) {
  const period = ordered(
    meals.filter(
      (m) => m.date >= plan.start && (!plan.closed || m.date <= plan.closed),
    ),
  ).reverse();
  const tagged = (m: Meal) => key(m.action) === key(plan.action);
  const after = weighed(period)
    .filter(
      (m) =>
        eligibleMeal(m, plan) &&
        tagged(m) &&
        (!plan.included || plan.included.includes(m.id)),
    )
    .slice(0, plan.lunches);
  const end = after.length === plan.lunches ? after.at(-1)?.date : plan.closed;
  const during = period.filter((m) => !end || m.date <= end);
  const scope = during.filter((m) => !eventOnly(plan) || m.event);
  const ready = weighed(scope);
  return {
    after,
    unmarked: ready.filter((m) => !m.action).length,
    other: ready.filter((m) => m.action && !tagged(m)).length,
    pending: scope.filter((m) => m.pending).length,
    // Tagged for this trial but ineligible, or weighed after it filled up.
    omitted: weighed(during).filter((m) => tagged(m) && !after.includes(m))
      .length,
  };
}

export function freezeTrials(next: Space): Space {
  let changed = false;
  const trials = next.trials.map((plan) => {
    if (plan.included) return plan;
    const { after } = progress(next.meals, plan);
    if (after.length !== plan.lunches) return plan;
    changed = true;
    return { ...plan, included: after.map((m) => m.id) };
  });
  return changed ? { ...next, trials } : next;
}

// Two-sided Student t 0.975 quantiles. Round degrees of freedom down
// to the next tabulated value for a slightly conservative interval.
const critical = [
  0, 12.7063, 4.3027, 3.1825, 2.7765, 2.5706, 2.4469, 2.3647, 2.3061, 2.2622,
  2.2282, 2.201, 2.1789, 2.1604, 2.1448, 2.1315, 2.12, 2.1099, 2.101, 2.0931,
  2.086, 2.0797, 2.0739, 2.0687, 2.0639, 2.0596, 2.0556, 2.0519, 2.0485, 2.0453,
  2.0423,
];
// Keep micrograms. Finer digits are rounding dust and must not decide a trial.
const tidy = (x: number) => Math.round(x * 1e6) / 1e6;
const mean = (xs: number[]) => tidy(sum(xs) / xs.length);
function perLunch(m: Meal) {
  return tidy(sum(m.dishes.map((d) => d.plate + d.unserved)) / m.people);
}

// Independent lunches, standardized to the observed trial menu/event mix.
// Each weighted mean contributes w² s²/n to Welch-Satterthwaite variance.
export function interval(before: Meal[], after: Meal[]) {
  let baseline = 0,
    variance = 0,
    denominator = 0;
  const menus = new Set(after.map(stratum));
  if (!menus.size) return null;
  for (const menu of menus) {
    const a = before.filter((m) => stratum(m) === menu).map(perLunch);
    const b = after.filter((m) => stratum(m) === menu).map(perLunch);
    if (a.length < 2 || b.length < 2) return null;
    const weight = b.length / after.length;
    baseline += weight * mean(a);
    for (const values of [a, b]) {
      const n = values.length,
        avg = mean(values);
      const v =
        (weight ** 2 * sum(values.map((x) => (x - avg) ** 2))) / (n * (n - 1));
      variance += v;
      denominator += v ** 2 / (n - 1);
    }
  }
  const df = denominator
    ? Math.max(1, Math.floor(variance ** 2 / denominator))
    : 30;
  const margin =
    Math.sqrt(variance) *
    (df >= 60 ? 2.0003 : df >= 40 ? 2.0211 : critical[Math.min(df, 30)]);
  baseline = tidy(baseline);
  const current = mean(after.map(perLunch));
  const difference = tidy(current - baseline);
  return {
    baseline,
    current,
    difference,
    bounds: [difference - margin, difference + margin],
  };
}

// A result must describe at least 80% of the trial. Lunches left out may have
// gone the other way, so a larger gap could reverse the overall picture.
// Exclusion looks at menu and event only, never at the measured waste.
const enough = (used: number, all: number) => used * 5 >= all * 4;
function split(pool: Meal[], after: Meal[]) {
  const size = (rows: Meal[], m: Meal) =>
    rows.filter((x) => stratum(x) === stratum(m)).length;
  const skipped = after.flatMap<{ meal: Meal; reason: "before" | "after" }>(
    (meal) =>
      size(pool, meal) < 2
        ? [{ meal, reason: "before" }]
        : size(after, meal) < 2
          ? [{ meal, reason: "after" }]
          : [],
  );
  const used = after.filter((m) => !skipped.some((s) => s.meal === m));
  return { used, skipped, before: pool.filter((m) => size(used, m)) };
}

// Chance of a "lower" verdict for 10% and 20% reductions, as a range over an
// 80% interval for the lunch-to-lunch variance pooled within control groups.
// Assumes independent lunches and a trial with the same group mix.
// Returns null when the controls are too few to estimate that variance.
export function detection(groups: Meal[][], lunches: number) {
  const total = sum(groups.map((g) => g.length));
  const free = total - groups.length;
  if (free < 10) return null;
  const rates = groups.map((g) => g.map(perLunch));
  const average = mean(rates.flat());
  const spread = sum(rates.flatMap((g) => g.map((x) => (x - mean(g)) ** 2)));
  if (!average || !spread) return null;
  return [0.1, 0.2].map((cut) =>
    [-1.2816, 1.2816].map((z) => {
      // Wilson-Hilferty approximation of the chi-square quantile.
      const c = 2 / (9 * free);
      const s2 = spread / (free * (1 - c + z * Math.sqrt(c)) ** 3);
      let variance = 0,
        denominator = 0;
      for (const g of groups) {
        const w = g.length / total,
          n = lunches * w;
        for (const [v, df] of [
          [(w * w * s2) / g.length, g.length - 1],
          [(w * w * s2 * (1 - cut) ** 2) / n, Math.max(1, n - 1)],
        ]) {
          variance += v;
          denominator += v ** 2 / df;
        }
      }
      const df = variance ** 2 / denominator;
      const t = critical[Math.min(30, Math.floor(df))];
      return normal(
        ((cut * average) / Math.sqrt(variance) - t) /
          Math.sqrt(1 + t ** 2 / (2 * df)),
      );
    }),
  );
}
// Logistic approximation of the normal distribution, within 0.0002.
const normal = (x: number) =>
  1 / (1 + Math.exp(-0.07056 * x ** 3 - 1.5976 * x));

export function assess(meals: Meal[], plan: Trial) {
  const { after, ...left } = progress(meals, plan);
  const count = after.length;
  const pool = controls(meals, plan);
  const { before, used, skipped } = split(pool, after);
  const base = {
    count,
    ...left,
    skipped,
    // Registered controls that were deleted, retagged or reopened since.
    lost: plan.controls ? plan.controls.length - pool.length : 0,
    reachable: enough(
      plan.lunches - skipped.filter((s) => s.reason === "before").length,
      plan.lunches,
    ),
  };
  if (count < plan.lunches) return { ...base, result: undefined };
  const estimate = enough(used.length, count) ? interval(before, used) : null;
  // Shortages count at every trial lunch, including those left out.
  const a = totals(before),
    b = totals(after);
  const reached =
    estimate && estimate.baseline > 0
      ? estimate.current * 100 <= estimate.baseline * (100 - plan.target) + 1e-3
      : null;
  const verdict: "insufficient" | "shortage" | "higher" | "lower" | "unclear" =
    !estimate
      ? "insufficient"
      : b.short * before.length > a.short * after.length
        ? "shortage"
        : estimate.bounds[0] > 0
          ? "higher"
          : estimate.bounds[1] < 0 && !b.short
            ? "lower"
            : "unclear";
  return {
    ...base,
    result: { before, after, used, estimate, reached, verdict },
  };
}
