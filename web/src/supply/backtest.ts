import { key, ordered, sum, type Meal } from "../core";
import { forecast } from "../forecast";

export function replay(
  meals: Meal[],
  dish: string,
  ratio: number,
  batch: number,
) {
  const history = ordered(
    meals.filter((m) => m.dishes.some((d) => key(d.name) === key(dish))),
  );
  return history.slice(0, 30).flatMap((m, i) => {
    const past = history.slice(i + 1, i + 61);
    const recent = past.slice(0, 5);
    if (!recent.length || m.short) return [];
    const people = Math.round(sum(recent.map((r) => r.people)) / recent.length);
    const decision = forecast(past, dish, {
      date: m.date,
      people,
      event: m.event,
      menu: m.dishes.map((d) => d.name),
      ratio,
      batch,
    }).result?.decision;
    if (!decision) return [];
    const d = m.dishes.find((d) => key(d.name) === key(dish))!;
    const delta = decision.prepare - (d.prepared - d.unserved);
    const left = Math.max(0, delta),
      missing = Math.max(0, -delta);
    return [
      {
        date: m.date,
        prepared: d.prepared,
        unserved: d.unserved,
        prepare: decision.prepare,
        left,
        missing,
        worse: left + ratio * missing > d.unserved,
      },
    ];
  });
}
