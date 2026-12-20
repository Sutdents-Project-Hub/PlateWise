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
  if (!rows.length) return "empty";
  if (!demo && rows.some((r) => r.source === "simulated")) return "simulated";
  const total = sum(rows.map((r) => r.grams));
  return replaceWeight(data, meal, dish, kind, total);
}
export function unmatched(data: Space, meal: string) {
  const menu = new Set(
    data.meals.find((m) => m.id === meal)?.dishes.map((d) => key(d.name)),
  );
  return data.readings.filter((r) => r.meal === meal && !menu.has(key(r.dish)));
}

export function replaceWeight(
  data: Space,
  meal: string,
  dish: string,
  kind: Reading["kind"],
  total: number,
  reopen = false,
) {
  const target = data.meals
    .find((m) => m.id === meal)
    ?.dishes.find((d) => d.name === dish);
  if (!target) return "empty";
  if (total + target[kind === "plate" ? "unserved" : "plate"] > target.prepared)
    return "prepared";
  const next = {
    ...data,
    meals: data.meals.map((m) =>
      m.id !== meal
        ? m
        : {
            ...m,
            pending: reopen || m.pending,
            dishes: m.dishes.map((d) =>
              d === target ? { ...d, [kind]: total } : d,
            ),
          },
    ),
  };
  return validListingTotals(next) ? next : "rescue";
}

export type Receipt = {
  before: number;
  after: number;
  pending: boolean;
  ids: string;
};
// Keep the first value through repeated applies, so undo returns to it.
export function confirmed(
  last: Receipt | undefined,
  before: number,
  after: number,
  pending: boolean,
  ids: string,
): Receipt {
  return last?.after === before
    ? { ...last, after, ids }
    : { before, after, pending, ids };
}
