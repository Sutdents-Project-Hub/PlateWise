import { key, ordered, sum, type Meal } from "./core";
import { decide, type Miss } from "./supply/decision";
type Context = Pick<Meal, "date" | "people" | "event"> & {
  weather?: Meal["weather"];
  menu?: string[];
  ratio?: number;
  batch?: number;
  // One prior-only headcount for each historical service. Omit in manual mode.
  predicted?: ReadonlyMap<string, number>;
};
// Every estimate learns from 60 lunches, is chosen on the 60 scores before it
// and gets its buffer from the 60 errors before it. Three windows rebuild each
// of those past estimates exactly as it was made.
const WINDOW = 60;
// Event days vary in their own way. With this many past errors from the same
// kind of day, use only those and show a risk percentage.
const ENOUGH = 20;
// Withhold an estimate after a long gap or far outside past headcounts.
function reach(past: Row[], next: Context) {
  const counts = past.map((r) => r.people);
  const min = Math.min(...counts),
    max = Math.max(...counts);
  const latest = past[past.length - 1].date;
  const age = (Date.parse(next.date) - Date.parse(latest)) / 86400000;
  return {
    min,
    max,
    latest,
    outside: next.people < min || next.people > max,
    stale: age > 60,
    blocked: age > 180 || next.people < min / 2 || next.people > max * 2,
  };
}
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
  const served = ordered(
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
    .reverse();
  const rows = served.filter((r) => !r.short).slice(-3 * WINDOW);
  const total = rows.length;
  const recent = rows.slice(-WINDOW);
  const n = recent.length;
  const shortages = served.filter(
    (r) => r.short && (total < WINDOW || r.date > recent[0].date),
  );
  const short = shortages.length;
  if (n < 3 || target.people < 1) return { n, short, result: null };
  const support = reach(recent, target);
  if (support.blocked) return { n, short, support, result: null };
  // One entry per lunch, empty when the candidate had no estimate.
  const scores = inputs.map((input) => ({
    input,
    trials: [] as ({ gain: number; reference: number } | null)[],
  }));
  const errors: ((Miss & { event: boolean }) | null)[] = [];
  // Predict first, then update candidate scores and signed calibration errors.
  function step(i: number, next: Context, actual?: Row) {
    const past = rows.slice(Math.max(0, i - WINDOW), i),
      baseline = mean(past.map((r) => r.taken));
    // The app gave no estimate that day, so there is nothing to score.
    if (actual && reach(past, next).blocked) {
      errors.push(null);
      for (const s of scores) s.trials.push(null);
      return;
    }
    let selected: Input | null = null,
      best = 0,
      estimate = baseline;
    for (const s of scores) {
      const prediction = predict(past, next, s.input);
      if (prediction !== undefined) {
        const tried = s.trials.slice(-WINDOW).filter((x) => x !== null);
        const gain = sum(tried.map((x) => x.gain));
        if (
          tried.length >= 10 &&
          gain > 0.15 * sum(tried.map((x) => x.reference)) &&
          tried.filter((x) => x.gain > 0).length >= 0.65 * tried.length &&
          gain > best
        ) {
          best = gain;
          selected = s.input;
          estimate = prediction;
        }
      }
      if (actual && i >= 5) {
        const loss = (x: number) => Math.abs(actual.taken - x) * actual.people;
        const reference = loss(baseline);
        s.trials.push(
          prediction === undefined
            ? null
            : { gain: reference - loss(prediction), reference },
        );
      }
    }
    if (actual)
      errors.push({
        event: actual.event,
        people: actual.people - next.people,
        taken: actual.taken - estimate,
      });
    return { selected, estimate: Math.round(estimate * next.people) };
  }
  for (let i = 3; i < total; i++) {
    const row = rows[i];
    // Automatic mode replays the headcount estimated before each lunch.
    const people = target.predicted
      ? target.predicted.get(row.date)
      : row.people;
    step(i, { ...row, people: people ?? row.people }, row);
  }
  const { selected, estimate } = step(total, target)!;
  const misses = errors.slice(-WINDOW).filter((e) => e !== null);
  const alike = misses.filter((e) => e.event === target.event);
  const bound = shortages
    .filter((r) => r.event === target.event)
    .sort((a, b) => b.taken - a.taken)[0];
  // Limit one censored observation to one quarter above the largest
  // uncensored serving in the same context (all usable rows if unseen).
  const comparable = recent.filter((r) => r.event === target.event);
  const cap =
    1.25 *
    Math.max(...(comparable.length ? comparable : recent).map((r) => r.taken));
  const floor = Math.min(bound?.taken ?? 0, cap);
  return {
    n,
    short,
    support,
    result: {
      floorDate: bound?.date,
      capped: !!bound && bound.taken > cap,
      estimate,
      scored: misses.length,
      alike: alike.length,
      enough: alike.length >= ENOUGH,
      selected,
      useModel: selected !== null,
      trials: Math.max(0, n - 5),
      unseen: !recent.some((m) => m.event === target.event),
      usual: mean(recent.map((r) => r.prepared)) * target.people,
      decision: decide(
        estimate,
        target.people,
        alike.length >= ENOUGH ? alike : misses,
        floor,
        target.ratio,
        target.batch,
      ),
    },
  };
}
