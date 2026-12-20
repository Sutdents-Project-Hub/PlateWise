import { key, sum, type Reading, type Space } from "../core";
import { validListingTotals } from "../rescue-core";

export function readings(
  data: Space,
  meal: string,
  dish: string,
  kind: Reading["kind"],
) {
  return data.readings.filter(
    (r) => r.meal === meal && key(r.dish) === key(dish) && r.kind === kind,
  );
}

export function apply(
  data: Space,
  meal: string,
  dish: string,
  kind: Reading["kind"],
  demo: boolean,
) {
  const rows = readings(data, meal, dish, kind);
  const target = data.meals
    .find((m) => m.id === meal)
    ?.dishes.find((d) => d.name === dish);
  if (!target || !rows.length) return "empty";
  if (!demo && rows.some((r) => r.source === "simulated")) return "simulated";
  const total = sum(rows.map((r) => r.grams));
  if (total + target[kind === "plate" ? "unserved" : "plate"] > target.prepared)
    return "prepared";
  const next = {
    ...data,
    meals: data.meals.map((m) =>
      m.id !== meal
        ? m
        : {
            ...m,
            dishes: m.dishes.map((d) =>
              d === target ? { ...d, [kind]: total } : d,
            ),
          },
    ),
  };
  return validListingTotals(next) ? next : "rescue";
}
