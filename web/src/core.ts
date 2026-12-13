import { z } from "zod";

export const key = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
export function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
const text = z.string().trim().min(1).max(60);
const count = z.int().min(1).max(50000);
const grams = z.int().min(0).max(100000000);
const factor = z.number().min(0).max(100000).nullable();
const date = z.iso.date().refine((s) => s <= day());
const dish = z.object({
  name: text,
  prepared: grams.min(1),
  unserved: grams,
  plate: grams,
  price: factor,
  carbon: factor,
});
export const reasons = [
  "portion",
  "taste",
  "time",
  "appetite",
  "other",
  "finished",
] as const;
export type Reason = (typeof reasons)[number];
export const votes = () => ({
  portion: 0,
  taste: 0,
  time: 0,
  appetite: 0,
  other: 0,
  finished: 0,
});
const meal = z.object({
  id: text,
  date,
  people: count,
  event: z.boolean(),
  short: z.boolean(),
  action: z.string().trim().max(100),
  votes: z.record(z.enum(reasons), z.int().min(0).max(100000)),
  dishes: z.array(dish).min(1).max(30),
});
const visit = z.object({
  id: text,
  date,
  shop: text,
  food: text,
  people: count,
  orders: count,
  left: z.int().min(0).max(100),
  note: z.string().trim().max(100),
});
export type Dish = z.infer<typeof dish>;
export type Meal = z.infer<typeof meal>;
export type Visit = z.infer<typeof visit>;
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
export const validMenu = (dishes: Dish[]) =>
  dishes.every((d) => d.plate + d.unserved <= d.prepared) &&
  new Set(dishes.map((d) => key(d.name))).size === dishes.length;
export const space = z
  .object({
    meals: z.array(meal.refine((m) => validMenu(m.dishes))).max(5000),
    visits: z.array(visit).max(5000),
    predictions: z
      .array(
        z
          .object({
            date: z.iso.date(),
            created: z.iso.date(),
            people: count,
            event: z.boolean(),
            dish: text,
            expected: z.int().min(0).max(Number.MAX_SAFE_INTEGER),
            model: z.boolean(),
          })
          .refine((p) => p.created <= p.date),
      )
      .max(10000)
      .default([]),
    samples: z
      .array(
        z.object({
          name: text,
          features: z.array(z.number().min(0).max(1)).length(64),
        }),
      )
      .max(500),
  })
  .refine(
    (s) =>
      new Set(s.meals.map((m) => m.date)).size === s.meals.length &&
      new Set(s.predictions.map((p) => p.date + key(p.dish))).size ===
        s.predictions.length &&
      new Set([...s.meals, ...s.visits].map((m) => m.id)).size ===
        s.meals.length + s.visits.length,
  );
export type Space = z.infer<typeof space>;
export const empty = (): Space => ({
  meals: [],
  visits: [],
  predictions: [],
  samples: [],
});
export function ordered<T extends { date: string }>(rows: T[]) {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date));
}
export function totals(meals: Meal[]) {
  const all = meals.flatMap((m) => m.dishes);
  const unserved = sum(all.map((d) => d.unserved)),
    plate = sum(all.map((d) => d.plate)),
    prepared = sum(all.map((d) => d.prepared));
  const waste = plate + unserved,
    people = sum(meals.map((m) => m.people));
  const cost = (f: "price" | "carbon") =>
    all.length && all.every((d) => d[f] != null)
      ? sum(all.map((d) => ((d[f] ?? 0) * (d.unserved + d.plate)) / 1000))
      : null;
  return {
    unserved,
    plate,
    prepared,
    waste,
    people,
    per: people ? waste / people : 0,
    rate: prepared ? (waste * 100) / prepared : 0,
    price: cost("price"),
    carbon: cost("carbon"),
    short: meals.filter((m) => m.short).length,
  };
}
export function rank(meals: Meal[]) {
  const rows = new Map<
    string,
    { name: string; waste: number; prepared: number }
  >();
  for (const d of meals.flatMap((m) => m.dishes)) {
    const k = key(d.name),
      r = rows.get(k) ?? { name: d.name, waste: 0, prepared: 0 };
    r.prepared += d.prepared;
    r.waste += d.plate + d.unserved;
    rows.set(k, r);
  }
  return [...rows.values()].sort((a, b) => b.waste - a.waste);
}
export function feedback(meals: Meal[]) {
  const result = votes();
  for (const m of meals) for (const r of reasons) result[r] += m.votes[r];
  return result;
}
export function suggestion(meals: Meal[]) {
  const { plate, unserved, waste, short } = totals(meals);
  if (short) return "short";
  if (!waste) return "observe";
  if (unserved > plate) return "supply";
  const v = feedback(meals);
  const top = reasons
    .filter((r) => r !== "finished")
    .sort((a, b) => v[b] - v[a]);
  return v[top[0]] > v[top[1]] ? top[0] : "ask";
}
export function reminders(visits: Visit[], shop: string) {
  const latest = new Map<string, Visit>();
  for (const v of ordered(visits))
    if (key(v.shop) === key(shop) && !latest.has(key(v.food)))
      latest.set(key(v.food), v);
  return [...latest.values()].filter((v) => v.left > 0);
}
export const freshDish = (): Dish => ({
  name: "",
  prepared: 0,
  unserved: 0,
  plate: 0,
  price: null,
  carbon: null,
});
export function demo(): Space {
  const meals: Meal[] = [];
  for (let i = 0; i < 24; i++) {
    const date = day(-i),
      people = 90 + ((i * 13) % 29),
      event = i % 5 === 2;
    const dishes = [
      "Rice",
      "Stir-fried cabbage",
      "Teriyaki chicken",
      "Tomato & egg",
    ].map((name, j) => {
      const prepared = people * [190, 105, 140, 85][j];
      const unserved = Math.round(
        prepared * (0.035 + ((i * 13 + j * 7) % 17) / 300 + (event ? 0.09 : 0)),
      );
      const plate = Math.round(
        prepared *
          ([0.1, 0.145, 0.04, 0.066][j] +
            Math.sin(i + j) * 0.024 +
            (i >= 7 ? 0.036 : 0)),
      );
      return {
        name,
        prepared,
        unserved,
        plate,
        price: [40, 65, 160, 110][j],
        carbon: [2.3, 0.5, 5, 3][j],
      };
    });
    meals.push({
      id: "m" + i,
      date,
      people,
      event,
      short: false,
      action: i < 7 ? "Portion options" : "",
      votes: {
        portion: 8 + (i % 6),
        taste: 4,
        time: i % 4,
        appetite: 3,
        other: 1,
        finished: 34 + (i % 9),
      },
      dishes,
    });
  }
  return {
    meals,
    predictions: [],
    samples: [],
    visits: [
      {
        id: "a",
        shop: "Corner Noodles",
        food: "Beef noodles",
        orders: 2,
        people: 2,
        date: day(-2),
        left: 25,
        note: "Order one small bowl next time",
      },
      {
        id: "b",
        shop: "Sun Kitchen",
        food: "Chicken rice",
        orders: 1,
        people: 1,
        date: day(-5),
        left: 0,
        note: "",
      },
    ],
  };
}
export function csv(data: Space, mode: string) {
  const rows: (string | number | null)[][] = [
    [
      "source",
      "lunch_date",
      "diners",
      "event",
      "shortage",
      "intervention",
      "menu_item",
      "prepared_g",
      "unserved_g",
      "plate_g",
      "TWD_per_kg",
      "kgCO2e_per_kg",
      ...reasons.map((x) => "meal_" + x),
    ],
  ];
  for (const m of ordered(data.meals))
    m.dishes.forEach((d, i) =>
      rows.push([
        mode,
        m.date,
        i ? null : m.people,
        +m.event,
        +m.short,
        m.action,
        d.name,
        d.prepared,
        d.unserved,
        d.plate,
        d.price,
        d.carbon,
        ...reasons.map((r) => (i ? null : m.votes[r])),
      ]),
    );
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((x) => {
            const s = String(x ?? "");
            return (
              '"' +
              (/^[\s]*[=+@-]/.test(s) ? "'" : "") +
              s.replaceAll('"', '""') +
              '"'
            );
          })
          .join(","),
      )
      .join("\r\n")
  );
}

// Match the nearest unused control with the same menu and event status.
export function compare(meals: Meal[], action: string) {
  const available = ordered(meals.filter((m) => !m.action));
  const trial = ordered(
    meals.filter((m) => m.action && key(m.action) === key(action)),
  );
  const signature = (m: Meal) =>
    JSON.stringify([m.event, m.dishes.map((d) => key(d.name)).sort()]);
  const start = trial.at(-1)?.date ?? "";
  const before: Meal[] = [],
    after: Meal[] = [];
  for (const m of trial) {
    const i = available.findIndex(
      (r) => r.date < start && signature(r) === signature(m),
    );
    if (i >= 0) {
      before.push(...available.splice(i, 1));
      after.push(m);
    }
  }
  return { before, after, skipped: trial.length - after.length };
}
