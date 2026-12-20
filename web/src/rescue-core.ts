import { key, type Partner, type Space, type Surplus } from "./core";

const minute = 60_000;
const day = 1440 * minute;
const taipeiOffset = 480 * minute;
export const travelKph = 20;
export const bufferMinutes = 15;
export const shortMinutes = 30;
export const checkNames = [
  "unserved",
  "temperature",
  "covered",
  "labelled",
] as const;
export const confirmed = {
  unserved: true,
  temperature: true,
  covered: true,
  labelled: true,
};

// WHO Five Keys: keep cooked food above 60°C while hot holding and promptly
// refrigerate perishable food, preferably below 5°C. These are manual checks,
// not a shelf-life calculator. Local rules and the school's lead set use-by.
export const safetySource =
  "https://cdn.who.int/media/docs/default-source/food-safety/five-keys-to-safer-food-poster/5keys-en.pdf";

// Taiwan is UTC+08:00 with no seasonal offset. Stored timestamps are UTC.
export function taipeiInput(ms: number) {
  return new Date(ms + taipeiOffset).toISOString().slice(0, 16);
}

export function parseTaipei(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return NaN;
  const ms = Date.parse(input + ":00+08:00");
  return Number.isFinite(ms) && taipeiInput(ms) === input ? ms : NaN;
}

const clockMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function isOpen(partner: Partner, at: number) {
  const sinceMidnight = (((at + taipeiOffset) % day) + day) % day;
  const open = clockMinutes(partner.open) * minute;
  const close = clockMinutes(partner.close) * minute;
  if (open === close) return true;
  return open < close
    ? sinceMidnight >= open && sinceMidnight < close
    : sinceMidnight >= open || sinceMidnight < close;
}

export function listingBudget(
  data: Pick<Space, "meals" | "surplus">,
  mealId: string,
  food: string,
) {
  const dish = data.meals
    .find((meal) => meal.id === mealId)
    ?.dishes.find((d) => key(d.name) === key(food));
  const listed = data.surplus.reduce(
    (grams, row) =>
      grams +
      (row.meal === mealId && key(row.food) === key(food) ? row.grams : 0),
    0,
  );
  return Math.max(0, (dish?.unserved ?? 0) - listed);
}

// Validate from shared save/restore so later lunch edits cannot invalidate source allocations.
export function validListingTotals(data: Pick<Space, "meals" | "surplus">) {
  const meals = new Map(
    data.meals.map((meal) => [
      meal.id,
      new Map(meal.dishes.map((dish) => [key(dish.name), dish.unserved])),
    ]),
  );
  for (const row of data.surplus) {
    if (row.meal === null) continue;
    const dishes = meals.get(row.meal);
    const food = key(row.food);
    const available = dishes?.get(food);
    if (!dishes || available === undefined || row.grams > available)
      return false;
    dishes.set(food, available - row.grams);
  }
  return true;
}

export function safetyIssues(item: Surplus, now: number) {
  const issues: ("checks" | "expired" | "time")[] = [];
  if (checkNames.some((name) => !item.checks[name])) issues.push("checks");
  const made = Date.parse(item.made);
  const useBy = Date.parse(item.useBy);
  if (!(made <= now && made < useBy)) issues.push("time");
  if (useBy <= now) issues.push("expired");
  return issues;
}

// Recognise both stored spellings of the demo allergens across the language toggle.
const allergenKey = (name: string) => {
  const label = key(name);
  if (["花生", "peanut", "peanuts"].includes(label)) return "peanuts";
  if (["大豆", "soy", "soya", "soybean", "soybeans"].includes(label))
    return "soy";
  return label;
};

export function compatible(item: Surplus, partner: Partner) {
  const avoid = new Set(partner.avoid.map(allergenKey));
  const allergens = item.allergens.filter((name) =>
    avoid.has(allergenKey(name)),
  );
  return { storage: partner.storage.includes(item.storage), allergens };
}

export type Candidate = {
  partner: Partner;
  score: number;
  eta: number;
  margin: number;
  available: number;
  recent: number;
  points: { time: number; distance: number; fit: number; fairness: number };
};

type Decision = {
  choices: Candidate[];
  rejected: { partner: Partner; reasons: string[]; allergens: string[] }[];
};

export function matching(
  data: Pick<Space, "partners" | "surplus">,
  now: number,
) {
  const capacity = new Map(data.partners.map((p) => [p.id, p.capacity]));
  const recent = new Map<string, number>();
  for (const row of data.surplus) {
    if (!row.partner) continue;
    if (row.status === "reserved")
      capacity.set(row.partner, (capacity.get(row.partner) ?? 0) - row.grams);
    const closed = Date.parse(row.closed ?? "");
    if (
      row.status === "collected" &&
      closed >= now - 7 * day &&
      closed <= now
    ) {
      recent.set(
        row.partner,
        (recent.get(row.partner) ?? 0) + (row.collected ?? 0),
      );
    }
  }

  const decisions = new Map<string, Decision>();
  for (const item of data.surplus) {
    if (item.status !== "open") continue;
    const issues = safetyIssues(item, now);
    const choices: Candidate[] = [];
    const rejected: Decision["rejected"] = [];
    for (const partner of data.partners) {
      const reasons: string[] = [...issues];
      const { storage, allergens } = compatible(item, partner);
      const eta =
        now +
        (Math.ceil((partner.km / travelKph) * 60) + bufferMinutes) * minute;
      const margin = Math.floor((Date.parse(item.useBy) - eta) / minute);
      const available = capacity.get(partner.id) ?? 0;
      const received = recent.get(partner.id) ?? 0;
      if (!storage) reasons.push("storage");
      if (allergens.length) reasons.push("allergens");
      if (!isOpen(partner, eta)) reasons.push("hours");
      if (eta >= Date.parse(item.useBy)) reasons.push("travel");
      if (available < item.grams) reasons.push("capacity");
      if (reasons.length) {
        rejected.push({ partner, reasons, allergens });
        continue;
      }

      const points = {
        time: Math.min(40, margin),
        distance: Math.round(20 / (1 + partner.km)),
        fit: Math.round((20 * item.grams) / available),
        fairness: Math.round(20 / (1 + received / 1000)),
      };
      choices.push({
        partner,
        eta,
        margin,
        available,
        recent: received,
        points,
        score: points.time + points.distance + points.fit + points.fairness,
      });
    }
    choices.sort(
      (a, b) => b.score - a.score || a.partner.id.localeCompare(b.partner.id),
    );
    decisions.set(item.id, { choices, rejected });
  }

  const items = data.surplus
    .filter((item) => decisions.get(item.id)?.choices.length)
    .sort(
      (a, b) =>
        Date.parse(a.useBy) - Date.parse(b.useBy) || a.id.localeCompare(b.id),
    );
  const left = new Map(capacity);
  let best = new Map<string, Candidate>();
  let bestGrams = 0;
  let bestScore = 0;
  // Seed a feasible answer. Search at most 60,000 nodes and only recurse for
  // up to 12 eligible items. Above either bound, keep the best feasible result.
  // Primary objective is assigned grams; summed suitability breaks ties.
  for (const item of items) {
    const choice = decisions
      .get(item.id)
      ?.choices.find((c) => left.get(c.partner.id)! >= item.grams);
    if (!choice) continue;
    left.set(choice.partner.id, left.get(choice.partner.id)! - item.grams);
    best.set(item.id, choice);
    bestGrams += item.grams;
    bestScore += choice.score;
  }

  let nodes = 0;
  let exact = items.length <= 12;
  const current = new Map<string, Candidate>();
  const remaining = items.map((item) => item.grams);
  for (let i = remaining.length - 2; i >= 0; i--)
    remaining[i] += remaining[i + 1];
  function search(i: number, grams: number, score: number) {
    if (++nodes > 60_000) {
      exact = false;
      return;
    }
    if (i === items.length) {
      if (grams > bestGrams || (grams === bestGrams && score > bestScore)) {
        best = new Map(current);
        bestGrams = grams;
        bestScore = score;
      }
      return;
    }
    if (grams + remaining[i] < bestGrams) return;
    const item = items[i];
    for (const candidate of decisions.get(item.id)!.choices) {
      const room = left.get(candidate.partner.id)!;
      if (room < item.grams) continue;
      left.set(candidate.partner.id, room - item.grams);
      current.set(item.id, candidate);
      search(i + 1, grams + item.grams, score + candidate.score);
      current.delete(item.id);
      left.set(candidate.partner.id, room);
      if (!exact) return;
    }
    search(i + 1, grams, score);
  }
  if (exact) {
    for (const [id, room] of capacity) left.set(id, room);
    search(0, 0, 0);
  }
  return {
    decisions,
    assignment: best,
    exact,
    grams: bestGrams,
    score: bestScore,
  };
}

export function collect(
  item: Surplus,
  now: number,
  grams: number,
  people: number | null,
  remainderId: string,
) {
  if (
    item.status !== "reserved" ||
    !item.partner ||
    safetyIssues(item, now).length ||
    !Number.isSafeInteger(grams) ||
    grams <= 0 ||
    grams > item.grams ||
    (people !== null &&
      (!Number.isSafeInteger(people) || people < 0 || people > 50000))
  )
    return null;
  const completed: Surplus = {
    ...item,
    grams,
    status: "collected",
    collected: grams,
    people,
    closed: new Date(now).toISOString(),
  };
  if (grams === item.grams) return [completed];
  const remainder: Surplus = {
    ...item,
    id: remainderId,
    grams: item.grams - grams,
    status: "open",
    partner: null,
    collected: null,
    people: null,
    closed: null,
    checks: {
      ...item.checks,
      temperature: false,
      covered: false,
      labelled: false,
    },
  };
  return [completed, remainder];
}

export function impact(rows: Surplus[]) {
  const result = { collected: 0, people: 0, discarded: 0 };
  for (const row of rows) {
    if (row.status === "collected") {
      result.collected += row.collected ?? 0;
      result.people += row.people ?? 0;
    }
    if (row.status === "discarded") result.discarded += row.grams;
  }
  return result;
}

export function rescueDemo(
  now = Date.now(),
): Pick<Space, "partners" | "surplus"> {
  const partners: Partner[] = [
    {
      id: "rescue-bamboo",
      name: "Bamboo Lane Pantry",
      kind: "foodbank",
      km: 1.2,
      capacity: 3500,
      storage: ["chilled", "ambient"],
      open: "00:00",
      close: "00:00",
      avoid: ["Peanuts"],
    },
    {
      id: "rescue-wind",
      name: "Wind Gate Community Kitchen",
      kind: "community",
      km: 2.8,
      capacity: 4500,
      storage: ["hot", "chilled"],
      open: "00:00",
      close: "00:00",
      avoid: ["Peanuts"],
    },
    {
      id: "rescue-hill",
      name: "Hill Lantern Shelter",
      kind: "shelter",
      km: 6.5,
      capacity: 1800,
      storage: ["chilled"],
      open: "00:00",
      close: "00:00",
      avoid: [],
    },
  ];
  const stamp = (m: number) => new Date(now + m * minute).toISOString();
  const open: Surplus = {
    id: "rescue-rice",
    meal: null,
    food: "Sweet potato rice",
    grams: 2600,
    storage: "hot",
    allergens: [],
    declared: true,
    made: stamp(-35),
    useBy: stamp(90),
    checks: confirmed,
    status: "open",
    partner: null,
    collected: null,
    people: null,
    closed: null,
  };
  const blocked: Surplus = {
    ...open,
    id: "rescue-tofu",
    food: "Peanut tofu",
    grams: 1500,
    storage: "chilled",
    allergens: ["Peanuts", "Soy"],
    checks: { ...confirmed, temperature: false },
  };
  const chilled: Surplus = {
    ...open,
    id: "rescue-cabbage",
    food: "Braised cabbage",
    grams: 1200,
    storage: "chilled",
    useBy: stamp(68),
  };
  const completed: Surplus = {
    ...open,
    id: "rescue-squash",
    food: "Roasted squash",
    grams: 2200,
    collected: 2200,
    people: 9,
    status: "collected",
    partner: partners[0].id,
    made: stamp(-1480),
    useBy: stamp(-1320),
    closed: stamp(-1410),
  };
  return { partners, surplus: [open, blocked, chilled, completed] };
}
