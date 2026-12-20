import { key, ordered, weighed, type Meal } from "../core";
import { forecast } from "../forecast";

export function replay(
  meals: Meal[],
  dish: string,
  ratio: number,
  batch: number,
) {
  const history = ordered(
    weighed(meals).filter((m) =>
      m.dishes.some((d) => key(d.name) === key(dish)),
    ),
  );
  return history.slice(0, 30).flatMap((m, i) => {
    const past = history.slice(i + 1);
    if (m.short) return [];
    const decision = forecast(past, dish, {
      date: m.date,
      people: m.people,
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

export function summarize(rows: ReturnType<typeof replay>, ratio: number) {
  return rows.reduce(
    (a, r) => ({
      prepared: a.prepared + r.prepared,
      prepare: a.prepare + r.prepare,
      logged: a.logged + r.unserved,
      left: a.left + r.left,
      missing: a.missing + r.missing,
      loss: a.loss + r.left + ratio * r.missing,
      worse: a.worse + Number(r.worse),
    }),
    {
      prepared: 0,
      prepare: 0,
      logged: 0,
      left: 0,
      missing: 0,
      loss: 0,
      worse: 0,
    },
  );
}
