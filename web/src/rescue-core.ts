import {
  key,
  type Partner,
  type Space,
  type Storage,
  type Surplus,
} from "./core";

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

// TFDA labeling notice 1071302165, section 2. These are the mandatory
// packaged-food categories; staff still review ingredients and cross-contact.
export const allergenSource =
  "https://foodlabel.fda.gov.tw/FdaFrontEndApp/Law/Edit?SystemId=2692d92b-ea65-4640-a17e-aa458a3f54bb";
export const allergenCodes = [
  "tfda:crustaceans",
  "tfda:mango",
  "tfda:peanuts",
  "tfda:milk",
  "tfda:eggs",
  "tfda:tree-nuts",
  "tfda:sesame",
  "tfda:gluten",
  "tfda:soy",
  "tfda:fish",
  "tfda:sulfites",
] as const;
export const isAllergenCode = (value: string) =>
  allergenCodes.some((code) => code === value);
export const otherPrefix = "other:";
export const otherAllergen = (value: string) =>
  value.startsWith(otherPrefix) ? value.slice(otherPrefix.length) : value;

// Conservative app limits, measured from preparation. The Ministry of
// Education's meal hygiene guide recommends serving hot-held food within
// four hours and limits ambient exposure. Ambient here is for shelf-stable
// food only. Cold limits use the short end of FoodSafety.gov leftover guidance;
// frozen storage times there are quality guides, not safety guarantees.
export const hotLimitSource =
  "https://cpd.moe.gov.tw/upload/634BC4F2-119C-7ECB-9A9B-12FABDAA765E/15984916551106.pdf#page=36";
export const coldLimitSource =
  "https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts";
const maxAge: Record<Storage, number> = {
  hot: 4 * 60 * minute,
  ambient: 2 * 60 * minute,
  chilled: 3 * day,
  frozen: 60 * day,
};
const validWindow = (item: Pick<Surplus, "made" | "useBy" | "storage">) =>
  Date.parse(item.useBy) - Date.parse(item.made) <= maxAge[item.storage];

// Taiwan is UTC+08:00 with no seasonal offset. Stored timestamps are UTC.
export function taipeiInput(ms: number) {
  return new Date(ms + taipeiOffset).toISOString().slice(0, 16);
}

export const taipeiDay = (ms: number) => taipeiInput(ms).slice(0, 10);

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
  ignoreId?: string,
) {
  const dish = data.meals
    .find((meal) => meal.id === mealId)
    ?.dishes.find((d) => key(d.name) === key(food));
  const listed = data.surplus.reduce(
    (grams, row) =>
      grams +
      (row.id !== ignoreId && row.meal === mealId && key(row.food) === key(food)
        ? row.grams
        : 0),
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

export function listingIssues(
  data: Pick<Space, "meals" | "surplus">,
  item: Surplus,
  now: number,
  previous?: Surplus,
  alternateNames: (food: string) => string[] = (food) => [food],
) {
  const made = Date.parse(item.made);
  const useBy = Date.parse(item.useBy);
  if (!(made <= now && made < useBy && useBy > now)) return "time";
  if (item.meal !== null) {
    const meal = data.meals.find((row) => row.id === item.meal);
    if (
      !meal ||
      meal.date !== taipeiDay(made) ||
      (meal.date !== taipeiDay(now) && previous?.meal !== item.meal)
    )
      return "source-date";
    if (item.grams > listingBudget(data, item.meal, item.food, previous?.id))
      return "source-weight";
  } else if (
    taipeiDay(made) === taipeiDay(now) &&
    !sameManual(item, previous) &&
    sourceDishes(data, item.food, now, alternateNames).length
  )
    return "source-required";
  return validWindow(item) ? null : "window";
}

// A saved manual listing stays editable, so allergen fixes are never blocked by
// a lunch logged later. Moving its preparation to another day checks it again.
const sameManual = (item: Surplus, previous?: Surplus) =>
  previous?.meal === null &&
  key(previous.food) === key(item.food) &&
  previous.grams === item.grams &&
  taipeiDay(Date.parse(previous.made)) === taipeiDay(Date.parse(item.made));

function sourceDishes(
  data: Pick<Space, "meals">,
  food: string,
  now: number,
  alternateNames: (food: string) => string[],
) {
  return data.meals
    .filter((meal) => meal.date === taipeiDay(now))
    .flatMap((meal) =>
      meal.dishes
        .filter((dish) =>
          alternateNames(dish.name).some((name) => key(name) === key(food)),
        )
        .map((dish) => ({ meal: meal.id, dish })),
    );
}

// False when today's dish has no unserved weight recorded yet.
export const sourceReady = (
  data: Pick<Space, "meals">,
  food: string,
  now: number,
  alternateNames: (food: string) => string[] = (food) => [food],
) =>
  sourceDishes(data, food, now, alternateNames).some(
    ({ dish }) => dish.unserved > 0,
  );

const fillers = new Set(["and", "with", "of", "the", "a", "in"]);
function nameParts(name: string) {
  const text = key(name);
  return {
    han: text.replace(/[^\p{Script=Han}]/gu, ""),
    words: new Set(
      text
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word && !fillers.has(word))
        .map((word) => word.replace(/oes$/, "o").replace(/([^s])s$/, "$1")),
    ),
  };
}

function similarName(a: string, b: string) {
  const x = nameParts(a);
  const y = nameParts(b);
  if (x.han && y.han) {
    const [short, long] = [x.han, y.han].sort((m, n) => m.length - n.length);
    return short.length > 1 && long.includes(short);
  }
  const [few, many] = [x.words, y.words].sort((m, n) => m.size - n.size);
  return few.size > 0 && [...few].every((word) => many.has(word));
}

// A reminder only. Similar names can still be different dishes.
export function similarDishes(
  data: Pick<Space, "meals" | "surplus">,
  food: string,
  now: number,
  previous?: Surplus,
  alternateNames: (food: string) => string[] = (food) => [food],
  source: string | null = null,
) {
  const names = alternateNames(food);
  const matches = (other: string) =>
    alternateNames(other).some((a) => names.some((b) => similarName(a, b)));
  const today = taipeiDay(now);
  const unique = (list: string[]) => [...new Set(list.filter(matches))];
  return {
    lunch:
      source === null
        ? unique(
            data.meals
              .filter((meal) => meal.date === today)
              .flatMap((meal) => meal.dishes.map((dish) => dish.name)),
          )
        : [],
    listed: unique(
      data.surplus
        .filter(
          (row) =>
            row.id !== previous?.id &&
            !(previous && batchOf(row) === batchOf(previous)) &&
            taipeiDay(Date.parse(row.made)) === today &&
            (source === null || row.meal !== source),
        )
        .map((row) => row.food),
    ),
  };
}

// Older splits only show their origin in the id.
const batchOf = (row: Surplus) =>
  row.batch ?? row.id.replace(/(~rest\d{0,3})+$/, "");
const splitFrom = (item: Surplus) => ({
  batch: batchOf(item),
  parent: item.id,
});

export function nearDuplicate(
  rows: Surplus[],
  item: Surplus,
  alternateNames: (food: string) => string[] = (food) => [food],
) {
  const names = new Set(alternateNames(item.food).map(key));
  return rows.some(
    (row) =>
      row.id !== item.id &&
      batchOf(row) !== batchOf(item) &&
      alternateNames(row.food).some((name) => names.has(key(name))) &&
      Math.abs(Date.parse(row.made) - Date.parse(item.made)) <= 60 * minute,
  );
}

export const unchecked = {
  unserved: false,
  temperature: false,
  covered: false,
  labelled: false,
};

export function editListing(previous: Surplus, next: Surplus): Surplus {
  const changed =
    previous.storage !== next.storage ||
    previous.made !== next.made ||
    previous.useBy !== next.useBy ||
    previous.declared !== next.declared ||
    previous.meal !== next.meal ||
    key(previous.food) !== key(next.food) ||
    JSON.stringify([...previous.allergens].sort()) !==
      JSON.stringify([...next.allergens].sort());
  return { ...next, checks: changed ? unchecked : next.checks };
}

export function safetyIssues(item: Surplus, now: number) {
  const issues: ("checks" | "declared" | "expired" | "time" | "window")[] = [];
  if (checkNames.some((name) => !item.checks[name])) issues.push("checks");
  if (!item.declared) issues.push("declared");
  const made = Date.parse(item.made);
  const useBy = Date.parse(item.useBy);
  if (!(made <= now && made < useBy)) issues.push("time");
  if (!validWindow(item)) issues.push("window");
  if (useBy <= now) issues.push("expired");
  return issues;
}

// An empty avoid list means "accepts everything" only after staff confirm it.
export const avoidUnconfirmed = (partner: Partner) =>
  !partner.declared && !partner.avoid.length;

export function compatible(item: Surplus, partner: Partner) {
  const avoid = new Set(partner.avoid.filter(isAllergenCode));
  const allergens = item.allergens.filter((name) => avoid.has(name));
  const manual =
    avoidUnconfirmed(partner) ||
    [...item.allergens, ...partner.avoid].some((name) => !isAllergenCode(name));
  return { storage: partner.storage.includes(item.storage), allergens, manual };
}

type RescueData = Pick<Space, "partners" | "surplus" | "meals">;

function validSource(data: Pick<Space, "meals">, item: Surplus) {
  return (
    item.meal === null ||
    data.meals.some(
      (meal) =>
        meal.id === item.meal &&
        meal.date === taipeiDay(Date.parse(item.made)) &&
        meal.dishes.some((dish) => key(dish.name) === key(item.food)),
    )
  );
}

function capacityUsed(rows: Surplus[], now: number) {
  const used = new Map<string, number>();
  for (const row of rows) {
    if (!row.partner) continue;
    const closed = Date.parse(row.closed ?? "");
    const grams =
      row.status === "reserved"
        ? row.grams
        : row.status === "collected" &&
            Number.isFinite(closed) &&
            taipeiDay(closed) === taipeiDay(now)
          ? (row.collected ?? 0)
          : 0;
    used.set(row.partner, (used.get(row.partner) ?? 0) + grams);
  }
  return used;
}

export function remainingCapacity(
  rows: Surplus[],
  partner: Partner,
  now: number,
  excludeId?: string,
) {
  return (
    partner.capacity -
    (capacityUsed(
      excludeId ? rows.filter((row) => row.id !== excludeId) : rows,
      now,
    ).get(partner.id) ?? 0)
  );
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

// agreed is a time one partner gave for one listing. It replaces the estimated
// travel time for that pair only.
export function matching(
  data: RescueData,
  now: number,
  agreed?: { item: string; partner: string; at: number },
) {
  const used = capacityUsed(data.surplus, now);
  const capacity = new Map(
    data.partners.map((p) => [p.id, p.capacity - (used.get(p.id) ?? 0)]),
  );
  const recent = new Map<string, number>();
  for (const row of data.surplus) {
    if (!row.partner) continue;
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
    const issues: string[] = safetyIssues(item, now);
    if (!validSource(data, item)) issues.push("source-date");
    const choices: Candidate[] = [];
    const rejected: Decision["rejected"] = [];
    for (const partner of data.partners) {
      const reasons: string[] = [...issues];
      const { storage, allergens, manual } = compatible(item, partner);
      const eta =
        agreed?.item === item.id && agreed.partner === partner.id
          ? agreed.at
          : now +
            (Math.ceil((partner.km / travelKph) * 60) + bufferMinutes) * minute;
      const margin = Math.floor((Date.parse(item.useBy) - eta) / minute);
      const available = capacity.get(partner.id) ?? 0;
      const received = recent.get(partner.id) ?? 0;
      if (!storage) reasons.push("storage");
      if (allergens.length) reasons.push("allergens");
      if (manual) reasons.push("manual");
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

export function reserveListing(
  data: RescueData,
  item: Surplus,
  partner: Partner,
  now: number,
  reviewed = false,
  arrival?: number,
) {
  const current = data.surplus.find((row) => row.id === item.id);
  if (!current || (arrival !== undefined && !(arrival > now))) return null;
  const decision = matching(
    data,
    now,
    arrival === undefined
      ? undefined
      : { item: current.id, partner: partner.id, at: arrival },
  ).decisions.get(current.id);
  const eligible =
    decision?.choices.some((choice) => choice.partner.id === partner.id) ||
    (reviewed &&
      decision?.rejected.some(
        (entry) =>
          entry.partner.id === partner.id &&
          entry.reasons.length === 1 &&
          entry.reasons[0] === "manual",
      ));
  return eligible
    ? { ...current, status: "reserved" as const, partner: partner.id }
    : null;
}

function reservationFits(
  data: RescueData,
  item: Surplus,
  partner: Partner,
  now: number,
  remaining: number,
  reviewed: boolean,
) {
  const rules = compatible(item, partner);
  return (
    !safetyIssues(item, now).length &&
    validSource(data, item) &&
    rules.storage &&
    !rules.allergens.length &&
    (!rules.manual || reviewed) &&
    item.grams <= remaining
  );
}

export function restoreRescueReservations(data: Space, now = Date.now()) {
  const partners = new Map(
    data.partners.map((partner) => [partner.id, partner]),
  );
  const used = capacityUsed(
    data.surplus.filter((row) => row.status === "collected"),
    now,
  );
  let released = 0;
  const surplus = data.surplus.map((row): Surplus => {
    if (row.status !== "reserved") return row;
    const partner = partners.get(row.partner ?? "");
    const usedGrams = used.get(partner?.id ?? "") ?? 0;
    if (
      !partner ||
      !reservationFits(
        data,
        row,
        partner,
        now,
        partner.capacity - usedGrams,
        false,
      )
    ) {
      released++;
      return {
        ...row,
        status: "open",
        partner: null,
        collected: null,
        people: null,
        closed: null,
      };
    }
    used.set(partner.id, usedGrams + row.grams);
    return row;
  });
  return { data: { ...data, surplus }, released };
}

export function collect(
  data: RescueData,
  entry: Surplus,
  now: number,
  grams: number,
  people: number | null,
  remainderId: string,
  reviewed = false,
) {
  const item = data.surplus.find((row) => row.id === entry.id);
  if (!item) return null;
  const partner = data.partners.find((row) => row.id === item.partner);
  if (
    item.status !== "reserved" ||
    !partner ||
    !reservationFits(
      data,
      item,
      partner,
      now,
      remainingCapacity(data.surplus, partner, now, item.id),
      reviewed,
    ) ||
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
    ...splitFrom(item),
    id: remainderId,
    grams: item.grams - grams,
    status: "open",
    partner: null,
    collected: null,
    people: null,
    closed: null,
    checks: {
      ...unchecked,
      unserved: item.checks.unserved,
    },
  };
  return [completed, remainder];
}

export const splitId = (id: string) => (id.length <= 52 ? id + "~rest" : null);

// Later remainders of the same batch add a number: ~rest, ~rest2, ~rest3.
const isSplitOf = (id: string, parent: string) => {
  const base = splitId(parent);
  return (
    !!base && id.startsWith(base) && /^\d{0,3}$/.test(id.slice(base.length))
  );
};

function freeSplitId(rows: Surplus[], id: string) {
  const base = splitId(id);
  const used = new Set(rows.map((row) => row.id));
  for (let n = 1; base && n < 1000; n++) {
    const next = n === 1 ? base : base + n;
    if (!used.has(next)) return next;
  }
  return crypto.randomUUID();
}

// Corrections move weight between the collected row and its open remainder.
// The batch total never changes.
export function correctCollection(
  data: RescueData,
  entry: Surplus,
  now: number,
  grams: number,
) {
  const item = data.surplus.find((row) => row.id === entry.id);
  if (!item) return null;
  const closed = Date.parse(item.closed ?? "");
  const partner = data.partners.find((row) => row.id === item.partner);
  if (
    item.status !== "collected" ||
    !partner ||
    !Number.isFinite(closed) ||
    taipeiDay(closed) !== taipeiDay(now) ||
    !Number.isSafeInteger(grams) ||
    grams <= 0 ||
    (grams > (item.collected ?? 0) &&
      grams > remainingCapacity(data.surplus, partner, now, item.id))
  )
    return null;
  const remainders = data.surplus.filter(
    (row) =>
      (row.parent ? row.parent === item.id : isSplitOf(row.id, item.id)) &&
      row.status === "open" &&
      row.meal === item.meal &&
      row.food === item.food &&
      row.made === item.made &&
      row.storage === item.storage &&
      row.useBy === item.useBy &&
      row.declared === item.declared &&
      JSON.stringify(row.allergens) === JSON.stringify(item.allergens),
  );
  const weights = new Map(remainders.map((row) => [row.id, row.grams]));
  const returned = item.grams - grams;
  const reopened: Surplus[] = [];
  if (returned > 0 && remainders.length)
    weights.set(remainders[0].id, remainders[0].grams + returned);
  else if (returned > 0)
    reopened.push({
      ...item,
      ...splitFrom(item),
      id: freeSplitId(data.surplus, item.id),
      grams: returned,
      status: "open",
      partner: null,
      collected: null,
      people: null,
      closed: null,
      checks: { ...unchecked, unserved: item.checks.unserved },
    });
  let extra = Math.max(0, -returned);
  for (const row of remainders) {
    const taken = Math.min(extra, row.grams);
    if (taken) weights.set(row.id, row.grams - taken);
    extra -= taken;
  }
  if (extra) return null;
  return data.surplus.flatMap((row): Surplus[] => {
    if (row.id === item.id)
      return [{ ...row, grams, collected: grams }, ...reopened];
    const left = weights.get(row.id);
    if (left === undefined) return [row];
    if (!left) return [];
    return [
      {
        ...row,
        grams: left,
        checks:
          left > row.grams
            ? { ...unchecked, unserved: row.checks.unserved }
            : row.checks,
      },
    ];
  });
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
      avoid: ["tfda:peanuts"],
      declared: true,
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
      avoid: ["tfda:peanuts"],
      declared: true,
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
      declared: true,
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
    allergens: ["tfda:peanuts", "tfda:soy"],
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
