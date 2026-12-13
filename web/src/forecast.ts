import { key, ordered, sum, type Meal } from "./core";
type Context = { date: string; people: number; event: boolean };
type Row = Context & { served: number };
const mean = (v: number[]) => sum(v) / v.length;
const features = (m: Context, avg: number) => [
  +m.event,
  (m.people - avg) / avg,
  ...Array.from({ length: 7 }, (_, i) =>
    Number(new Date(m.date + "T12:00").getDay() === i),
  ),
];
// Fit grams served per diner with L2 regularization and an unpenalized intercept. Only past data informs scaling.
function fit(rows: Row[], target: Context) {
  const avg = mean(rows.map((r) => r.people));
  const x = rows.map((r) => features(r, avg)),
    y = rows.map((r) => r.served / r.people);
  const centers = x[0].map((_, j) => mean(x.map((a) => a[j])));
  const baseline = mean(y),
    weights = centers.map(() => 0);
  const errors = y.map((n) => n - baseline);
  for (let k = 0; k < 30; k++)
    for (let j = 0; j < weights.length; j++) {
      const col = x.map((a) => a[j] - centers[j]);
      const next =
        sum(col.map((v, i) => v * (errors[i] + v * weights[j]))) /
        (1 + sum(col.map((v) => v * v)));
      col.forEach((v, i) => (errors[i] -= v * (next - weights[j])));
      weights[j] = next;
    }
  const prediction =
    baseline +
    sum(features(target, avg).map((v, j) => (v - centers[j]) * weights[j]));
  return {
    avg: baseline * target.people,
    model: Math.max(0, prediction * target.people),
  };
}
export function forecast(meals: Meal[], dish: string, target: Context) {
  const history = ordered(meals.filter((m) => m.date < target.date))
    .flatMap((m) => {
      const d = m.dishes.find((d) => key(d.name) === key(dish));
      return d ? [{ ...m, served: d.prepared - d.unserved }] : [];
    })
    .slice(0, 60)
    .reverse();
  const rows = history.filter((m) => !m.short);
  const n = rows.length,
    short = history.length - n;
  if (n < 3 || target.people < 1) return { n, short, result: null };
  const trials = rows.slice(5).map((r, i) => {
    const p = fit(rows.slice(0, i + 5), r);
    return {
      avg: Math.abs(p.avg - r.served),
      model: Math.abs(p.model - r.served),
    };
  });
  const mae =
    trials.length >= 3
      ? {
          avg: mean(trials.map((t) => t.avg)),
          model: mean(trials.map((t) => t.model)),
        }
      : null;
  const useModel =
    !!mae && mae.model < mae.avg && rows.some((m) => m.event === target.event);
  const estimate = fit(rows, target)[useModel ? "model" : "avg"];
  const error = mae?.[useModel ? "model" : "avg"];
  return {
    n,
    short,
    result: {
      estimate,
      error,
      mae,
      useModel,
      trials: trials.length,
      unseen: !rows.some((m) => m.event === target.event),
    },
  };
}
