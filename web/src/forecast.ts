import { key, ordered, sum, type Meal } from "./core";
import { decide } from "./supply/decision";
type Context = Pick<Meal, "date" | "people" | "event"> & {
  weather?: Meal["weather"];
  menu?: string[];
  ratio?: number;
  batch?: number;
  // One prior-only headcount for each historical service. Omit in manual mode.
  predicted?: ReadonlyMap<string, number>;
};
type Row = Context & { taken: number; prepared: number; short: boolean };
const mean = (a: number[]) => sum(a) / a.length;
export const inputs = [
  "event",
  "weekday",
  "attendance",
  "high",
  "rain",
  "menu",
] as const;
type Input = (typeof inputs)[number];
const weekday = (m: Context) => new Date(m.date).getUTCDay();
const combination = (m: Context) => JSON.stringify(m.menu?.map(key).sort());

// One ridge slope per candidate, with an unpenalized intercept. Categorical
// contrasts ask whether the past lunch matches the target category.
function predict(rows: Row[], target: Context, input: Input) {
  const value = (m: Context) => {
    switch (input) {
      case "high":
        return m.weather?.high;
      case "rain":
        return m.weather?.rain;
      case "attendance":
        return m.people;
      case "event":
        return +m.event;
      case "menu":
        return m.menu
          ? Number(combination(m) === combination(target))
          : undefined;
      case "weekday":
        return Number(weekday(m) === weekday(target));
    }
  };
  const x = value(target);
  if (x === undefined) return;
  const pairs = rows.flatMap((m) => {
    const v = value(m);
    return v === undefined ? [] : [{ v, y: m.taken }];
  });
  if (pairs.length < 3) return;
  const xs = pairs.map((p) => p.v);
  if (x < Math.min(...xs) || x > Math.max(...xs)) return;
  const center = mean(xs),
    base = mean(pairs.map((p) => p.y));
  const variance = mean(xs.map((v) => (v - center) ** 2));
  if (!variance) return;
  const slope =
    sum(pairs.map((p) => (p.v - center) * (p.y - base))) /
    ((pairs.length + 1) * variance);
  return Math.max(0, base + slope * (x - center));
}
export function forecast(meals: Meal[], dish: string, target: Context) {
  const history = ordered(
    meals.filter((m) => !m.pending && m.date < target.date),
  )
    .flatMap((m) => {
      const d = m.dishes.find((d) => key(d.name) === key(dish));
      return d
        ? [
            {
              ...m,
              menu: m.dishes.map((d) => d.name),
              taken: (d.prepared - d.unserved) / m.people,
              prepared: d.prepared / m.people,
            },
          ]
        : [];
    })
    .slice(0, 60)
    .reverse();
  const rows = history.filter((r) => !r.short);
  const n = rows.length,
    short = history.length - n;
  if (n < 3 || target.people < 1) return { n, short, result: null };
  const counts = rows.map((r) => r.people);
  const min = Math.min(...counts),
    max = Math.max(...counts);
  const latest = rows[n - 1].date;
  const age = (Date.parse(target.date) - Date.parse(latest)) / 86400000;
  const support = {
    min,
    max,
    latest,
    outside: target.people < min || target.people > max,
    stale: age > 60,
    blocked: age > 180 || target.people < min / 2 || target.people > max * 2,
  };
  if (support.blocked) return { n, short, support, result: null };
  const scores = inputs.map((input) => ({
    input,
    gain: 0,
    count: 0,
    reference: 0,
    wins: 0,
  }));
  const errors: number[] = [];
  // Predict first, then update candidate scores and signed calibration errors.
  function step(i: number, next: Context, actual?: number, grams?: number) {
    const past = rows.slice(0, i),
      baseline = mean(past.map((r) => r.taken));
    let selected: Input | null = null,
      best = 0,
      estimate = baseline;
    for (const s of scores) {
      const prediction = predict(past, next, s.input);
      if (prediction === undefined) continue;
      if (
        s.count >= 10 &&
        s.gain > 0.15 * s.reference &&
        s.wins >= 0.65 * s.count &&
        s.gain > best
      ) {
        best = s.gain;
        selected = s.input;
        estimate = prediction;
      }
      if (actual !== undefined && i >= 5) {
        s.count++;
        const reference = Math.abs(actual - baseline) * next.people;
        const gain = reference - Math.abs(actual - prediction) * next.people;
        s.reference += reference;
        s.gain += gain;
        if (gain > 0) s.wins++;
      }
    }
    if (actual !== undefined) {
      // In automatic mode the residual is a single whole-lunch error.
      errors.push(
        grams !== undefined
          ? grams - Math.round(estimate * next.people)
          : actual - estimate,
      );
    }
    return { selected, estimate: Math.round(estimate * next.people) };
  }
  for (let i = 3; i < n; i++) {
    const row = rows[i];
    if (!target.predicted) step(i, row, row.taken);
    else {
      const people = target.predicted.get(row.date);
      if (people) {
        const grams = Math.round(row.taken * row.people);
        step(i, { ...row, people }, grams / people, grams);
      }
    }
  }
  const { selected, estimate } = step(n, target);
  const bound = history
    .filter((r) => r.short && r.event === target.event)
    .sort((a, b) => b.taken - a.taken)[0];
  // Limit one censored observation to one quarter above the largest
  // uncensored serving in the same context (all usable rows if unseen).
  const comparable = rows.filter((r) => r.event === target.event);
  const cap =
    1.25 *
    Math.max(...(comparable.length ? comparable : rows).map((r) => r.taken));
  const floor = Math.min(bound?.taken ?? 0, cap);
  return {
    n,
    short,
    support,
    result: {
      floorDate: bound?.date,
      capped: !!bound && bound.taken > cap,
      estimate,
      errorCount: errors.length,
      selected,
      useModel: selected !== null,
      trials: Math.max(0, n - 5),
      unseen: !rows.some((m) => m.event === target.event),
      usual: mean(rows.map((r) => r.prepared)) * target.people,
      decision: decide(
        estimate,
        target.people,
        errors,
        floor,
        target.ratio,
        target.batch,
        target.predicted ? "grams" : "perDiner",
      ),
    },
  };
}
