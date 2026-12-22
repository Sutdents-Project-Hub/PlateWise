import { key, ordered, sum, type Meal } from "../core";

export function recentPreparation(
  meals: Meal[],
  dish: string,
  date: string,
  event: boolean,
  prepare: number,
  batch: number,
) {
  const name = key(dish);
  const rows = ordered(
    meals.filter(
      (m) => m.date < date && m.event === event && !m.pending && !m.short,
    ),
  )
    .flatMap((m) => m.dishes.filter((d) => key(d.name) === name))
    .slice(0, 5);
  const count = rows.length;
  if (!count) return null;
  const prepared = sum(rows.map((d) => d.prepared)) / count;
  const delta = prepare - prepared;
  return {
    count,
    prepared,
    unserved: sum(rows.map((d) => d.unserved)) / count,
    change: Math.abs(delta) < batch ? 0 : delta,
  };
}
