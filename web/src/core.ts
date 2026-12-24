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
// The next weekday after today.
export function nextLunch() {
  let offset = 1;
  while ([0, 6].includes(new Date(day(offset)).getUTCDay())) offset++;
  return day(offset);
}
const text = z.string().trim().min(1).max(60);
const count = z.int().min(1).max(50000);
const grams = z.int().min(0).max(100000000);
const factor = z.number().min(0).max(100000).nullable();
// Forms cap dates at today. Stored records allow one extra day so that a
// backup made in Taiwan still opens in a time zone that is behind it.
const date = z.iso.date().refine((s) => s <= day(1));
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
  // Waste has not been weighed yet. Its zero weights are placeholders.
  pending: z.boolean().default(false),
  // Observed weather for the service day. null means not recorded, never zero.
  weather: z
    .object({
      high: z.number().min(-60).max(60),
      rain: z.number().min(0).max(2000),
    })
    .nullable()
    .default(null),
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
// Surplus may only hold unserved food. Plate waste never enters redistribution.
export const storages = ["hot", "chilled", "frozen", "ambient"] as const;
const stamp = z.iso.datetime();
const partner = z.object({
  id: text,
  name: text,
  kind: z.enum(["foodbank", "shelter", "community", "school"]),
  km: z.number().min(0).max(500),
  capacity: grams.min(1),
  storage: z.array(z.enum(storages)).min(1).max(4),
  open: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  close: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  avoid: z.array(text).max(20),
  // Staff confirmed the avoid list with the partner, including an empty one.
  declared: z.boolean().optional(),
});
const surplus = z
  .object({
    id: text,
    meal: text.nullable(),
    food: text,
    grams: grams.min(1),
    storage: z.enum(storages),
    allergens: z.array(text).max(20),
    // Staff confirmed the allergen list, including an empty one.
    declared: z.boolean().default(false),
    made: stamp,
    useBy: stamp,
    checks: z.object({
      unserved: z.boolean(),
      temperature: z.boolean(),
      covered: z.boolean(),
      labelled: z.boolean(),
    }),
    status: z.enum(["open", "reserved", "collected", "discarded"]),
    partner: text.nullable(),
    // Reported by the receiving partner at handover. null means not reported.
    collected: grams.nullable(),
    people: z.int().min(0).max(50000).nullable(),
    closed: stamp.nullable(),
    // Split weight keeps its first listing and the collection it came from.
    batch: text.optional(),
    parent: text.optional(),
  })
  .refine((x) => x.made < x.useBy)
  .refine((x) => x.collected === null || x.collected <= x.grams)
  .refine(
    (x) =>
      x.status === "open" || x.status === "discarded" || x.partner !== null,
  );
export const causes = ["unused", "cooked", "dining"] as const;
const waste = z.object({
  id: text,
  date,
  food: text,
  grams: grams.min(1),
  cause: z.enum(causes),
  note: z.string().trim().max(100),
  // The purchase this came out of, so stock and waste stay in balance.
  batch: text.optional(),
});
const pantry = z
  .object({
    id: text,
    food: text,
    grams: grams.min(1),
    // Grams still at home. null means the whole purchase. Grams keep the history.
    left: grams.nullable().default(null),
    bought: date,
    useBy: z.iso.date().nullable(),
    done: z.iso.date().nullable(),
  })
  .refine((p) => p.left === null || p.left <= p.grams);
// One weighing at the tray return or serving line.
const reading = z.object({
  id: text,
  meal: text,
  dish: text,
  at: stamp,
  grams: grams.min(1),
  kind: z.enum(["plate", "unserved"]),
  source: z.enum(["scale", "manual", "simulated"]),
});
// A change the school commits to before seeing its result.
const trial = z
  .object({
    id: text,
    action: z.string().trim().min(1).max(100),
    dish: text.nullable(),
    cause: z.enum(["portion", "taste", "time", "appetite", "supply", "other"]),
    start: z.iso.date(),
    lunches: z.int().min(3).max(60),
    included: z.array(text).max(60).optional(),
    // Comparison lunches fixed at registration.
    controls: z.array(text).max(60).optional(),
    target: z.int().min(1).max(90),
    created: date,
    closed: date.nullable(),
    note: z.string().trim().max(200),
  })
  .refine((x) => x.created <= x.start)
  .refine((x) => new Set(x.controls).size === (x.controls?.length ?? 0))
  .refine(
    (x) =>
      !x.included ||
      (x.included.length <= x.lunches &&
        new Set(x.included).size === x.included.length),
  );
export type Reading = z.infer<typeof reading>;
export type Trial = z.infer<typeof trial>;
export type Storage = (typeof storages)[number];
export type Partner = z.infer<typeof partner>;
export type Surplus = z.infer<typeof surplus>;
export type Cause = (typeof causes)[number];
export type Waste = z.infer<typeof waste>;
export type Pantry = z.infer<typeof pantry>;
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
            // Suggested preparation after the shortage/waste trade-off.
            prepare: z.int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
            // Interval for grams taken, frozen when the forecast was saved.
            lower: z.int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
            upper: z.int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
          })
          .refine((p) => p.created <= p.date)
          .refine(
            (p) =>
              (p.lower === undefined) === (p.upper === undefined) &&
              (p.lower ?? 0) <= (p.upper ?? 0),
          ),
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
    partners: z.array(partner).max(200).default([]),
    surplus: z.array(surplus).max(5000).default([]),
    waste: z.array(waste).max(5000).default([]),
    pantry: z.array(pantry).max(2000).default([]),
    // Days the household confirmed nothing was thrown away.
    clear: z.array(date).max(5000).default([]),
    readings: z.array(reading).max(20000).default([]),
    trials: z.array(trial).max(500).default([]),
    household: z
      .object({ people: count, meals: z.int().min(0).max(21) })
      .default({ people: 4, meals: 10 }),
  })
  .refine(
    (s) =>
      [s.partners, s.surplus, s.waste, s.pantry, s.readings, s.trials].every(
        (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
      ) &&
      new Set(s.clear).size === s.clear.length &&
      s.waste.every((w) => !s.clear.includes(w.date)) &&
      s.surplus.every(
        (x) => !x.partner || s.partners.some((p) => p.id === x.partner),
      ),
  )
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
  partners: [],
  surplus: [],
  waste: [],
  pantry: [],
  clear: [],
  readings: [],
  trials: [],
  household: { people: 4, meals: 10 },
});
export function ordered<T extends { date: string }>(rows: T[]) {
  return [...rows].sort((a, b) => b.date.localeCompare(a.date));
}
// Analysis uses only lunches whose waste was weighed.
export const weighed = (meals: Meal[]) => meals.filter((m) => !m.pending);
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
    {
      name: string;
      waste: number;
      unserved: number;
      plate: number;
      prepared: number;
    }
  >();
  for (const d of meals.flatMap((m) => m.dishes)) {
    const k = key(d.name),
      r = rows.get(k) ?? {
        name: d.name,
        waste: 0,
        unserved: 0,
        plate: 0,
        prepared: 0,
      };
    r.prepared += d.prepared;
    r.unserved += d.unserved;
    r.plate += d.plate;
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
// Simulated scenario, not evidence: one class is away on event days,
// but the kitchen still cooks for the usual turnout with a small buffer.
export function demo(): Space {
  const meals: Meal[] = [];
  let offset = 0;
  for (let i = 0; i < 40; i++) {
    while (i && [0, 6].includes(new Date(day(-offset)).getUTCDay())) offset++;
    const date = day(-offset++);
    const event = i % 5 === 2 || i % 5 === 3;
    const usual = 110;
    const people =
      usual +
      Math.round(Math.sin(i * 1.3)) -
      (event ? 20 + Math.round(Math.cos(i * 1.3)) : 0);
    const trial = i >= 14 && i < 24;
    const dishes = [
      "Rice",
      "Stir-fried cabbage",
      i % 2 ? "Braised tofu" : "Teriyaki chicken",
      "Tomato & egg",
    ].map((name, j) => {
      const serving = [180, 95, i % 2 ? 115 : 130, 80][j];
      const prepared =
        Math.round(((usual + 5 + Math.cos(i * 1.7 + j)) * serving) / 100) * 100;
      const take =
        serving *
        (0.95 + 0.05 * Math.sin(i * 1.7 + 1.6 * j) + 0.01 * Math.cos(i * 0.67));
      const unserved = prepared - Math.round(people * take);
      const plate = Math.round(
        prepared *
          ([0.115, 0.14, 0.054, 0.081][j] +
            0.018 * Math.sin(i * 0.9 + j) +
            0.012 * Math.cos(2.3 * i) -
            (trial ? 0.022 : 0)),
      );
      return {
        name,
        prepared,
        unserved,
        plate,
        price: [40, 65, i % 2 ? 85 : 160, 110][j],
        carbon: [2.3, 0.5, i % 2 ? 2 : 5, 3][j],
      };
    });
    meals.push({
      id: "m" + i,
      date,
      people,
      event,
      short: false,
      action: trial ? "Portion options" : "",
      pending: false,
      weather: {
        high: Math.round(24 + 4 * Math.sin(i * 0.45) + Math.cos(i * 1.4)),
        rain:
          Math.sin(i * 1.8) > 0.44 ? Math.round(11 + 8 * Math.cos(i * 0.7)) : 0,
      },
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
    ...empty(),
    meals,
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
      "weighing_pending",
      "intervention",
      "high_c",
      "rain_mm",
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
        +m.pending,
        m.action,
        m.weather?.high ?? null,
        m.weather?.rain ?? null,
        d.name,
        d.prepared,
        // In a pending lunch, zero only means that nothing was weighed yet.
        m.pending ? d.unserved || null : d.unserved,
        m.pending ? d.plate || null : d.plate,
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
