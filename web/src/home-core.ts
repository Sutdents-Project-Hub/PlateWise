import {
  day,
  key,
  reminders,
  ordered,
  sum,
  type Pantry,
  type Space,
  type Visit,
  type Waste,
} from "./core";

type Household = Space["household"];
export const purchaseWeeks = 4;
export const minPurchaseWeeks = 3;
export const minCauseDays = 2;
export const adjustmentLimit = 0.25;
export const estimatedNote = "household: estimated portion";
export const weighedNote = "household: scale weight";

// UTC arithmetic on calendar labels keeps Mondays and offsets independent of DST.
export function offsetDate(date: string, days: number) {
  const stamp = new Date(date + "T00:00:00Z");
  stamp.setUTCDate(stamp.getUTCDate() + days);
  return stamp.toISOString().slice(0, 10);
}

export function weekStart(date: string) {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  return offsetDate(date, -((weekday + 6) % 7));
}

export function setClearDay(
  data: Space,
  date: string,
  clear: boolean,
): Space | null {
  if (clear && data.waste.some((row) => row.date === date)) return null;
  return {
    ...data,
    clear: clear
      ? [...new Set([...data.clear, date])]
      : data.clear.filter((day) => day !== date),
  };
}

export const remainingGrams = (batch: Pantry) =>
  batch.done === null ? (batch.left ?? batch.grams) : 0;

export function removePantryGrams(
  batch: Pantry,
  grams: number,
  today: string,
): Pantry | null {
  const available = remainingGrams(batch);
  if (
    !Number.isInteger(grams) ||
    grams < 1 ||
    grams > available ||
    today < batch.bought
  )
    return null;
  const left = available - grams;
  return { ...batch, left, done: left === 0 ? today : null };
}

export const discardedGrams = (waste: Waste[], id: string) =>
  sum(waste.filter((row) => row.batch === id).map((row) => row.grams));

export function addHouseholdWaste(
  data: Space,
  row: Waste,
  batchId?: string,
): Space | null {
  const batch = data.pantry.find((item) => item.id === batchId);
  const remaining = batch
    ? removePantryGrams(batch, row.grams, row.date)
    : null;
  if (batchId && !remaining) return null;
  const linked = remaining ? { ...row, batch: batchId } : row;
  return {
    ...data,
    waste: [linked, ...data.waste],
    clear: data.clear.filter((date) => date !== row.date),
    pantry: remaining
      ? data.pantry.map((item) => (item.id === batchId ? remaining : item))
      : data.pantry,
  };
}

// Open batches of the same food that existed on the waste date, oldest use-by first.
export const stockFor = (pantry: Pantry[], food: string, date: string) =>
  useFirst(pantry).filter(
    (batch) => key(batch.food) === key(food) && batch.bought <= date,
  );

// An entry taken from several purchases is stored in parts: the first keeps the
// entry's UUID and the others add "-1", "-2". Any part may be renamed or deleted.
const entryOf = (id: string) =>
  /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})-\d+$/i.exec(id)?.[1] ?? id;

// Grams in the latest entry for a food, with its parts added up.
export function lastPortion(waste: Waste[], food: string) {
  const same = ordered(waste).filter((row) => key(row.food) === key(food));
  if (!same.length) return undefined;
  const entry = entryOf(same[0].id);
  return sum(
    same.filter((row) => entryOf(row.id) === entry).map((row) => row.grams),
  );
}

// Takes the entry out of matching stock. Any amount beyond stock stays unlinked.
export function addStockWaste(data: Space, row: Waste): Space {
  let rest = row.grams;
  let next = data;
  const rows: Waste[] = [];
  for (const batch of stockFor(data.pantry, row.food, row.date)) {
    if (rest === 0) break;
    const grams = Math.min(rest, remainingGrams(batch));
    const part = {
      ...row,
      grams,
      id: rows.length ? row.id + "-" + rows.length : row.id,
    };
    const added = addHouseholdWaste(next, part, batch.id);
    if (!added) continue;
    next = { ...added, waste: added.waste.slice(1) };
    rows.push(added.waste[0]);
    rest -= grams;
  }
  if (rest > 0)
    rows.push({
      ...row,
      grams: rest,
      id: rows.length ? row.id + "-" + rows.length : row.id,
    });
  return {
    ...next,
    waste: [...rows, ...data.waste],
    clear: data.clear.filter((date) => date !== row.date),
  };
}

// Returned grams cannot exceed what was bought less what was thrown away.
export function restorePantry(
  batch: Pantry,
  grams: number,
  waste: Waste[],
): Pantry | null {
  if (
    remainingGrams(batch) > 0 ||
    !Number.isInteger(grams) ||
    grams < 1 ||
    grams > batch.grams - discardedGrams(waste, batch.id)
  )
    return null;
  return { ...batch, left: grams, done: null };
}

export const restoreLimit = (batch: Pantry, waste: Waste[]) =>
  batch.grams - discardedGrams(waste, batch.id);

// Grams that can go back to the purchase when this entry is deleted.
export function returnable(data: Space, row: Waste) {
  const batch = data.pantry.find((item) => item.id === row.batch);
  if (!batch) return 0;
  const others = discardedGrams(data.waste, batch.id) - row.grams;
  return Math.max(
    0,
    Math.min(row.grams, batch.grams - others - remainingGrams(batch)),
  );
}

// Entries saved before purchases were linked. Nobody can tell which batch
// they came from.
export const unlinkedWaste = (batch: Pantry, waste: Waste[]) =>
  waste.some(
    (row) =>
      !row.batch &&
      row.cause !== "dining" &&
      key(row.food) === key(batch.food) &&
      row.date >= batch.bought,
  );

// Removes a waste entry. Linked grams go back to stock only when asked.
export function deleteWaste(
  data: Space,
  id: string,
  returnStock: boolean,
): Space | null {
  const row = data.waste.find((item) => item.id === id);
  if (!row) return null;
  const waste = data.waste.filter((item) => item.id !== id);
  const batch = data.pantry.find((item) => item.id === row.batch);
  if (!returnStock || !batch) return { ...data, waste };
  const left = remainingGrams(batch) + returnable(data, row);
  if (left < 1) return { ...data, waste };
  return {
    ...data,
    waste,
    pantry: data.pantry.map((item) =>
      item.id === batch.id ? { ...item, left, done: null } : item,
    ),
  };
}

// Corrections may not leave less than the remaining plus discarded grams.
export function editPantry(
  batch: Pantry,
  change: { grams?: number; left?: number },
  waste: Waste[],
): Pantry | null {
  const grams = change.grams ?? batch.grams;
  const open = remainingGrams(batch) > 0;
  if (change.left !== undefined && !open) return null;
  const left = change.left ?? (open ? remainingGrams(batch) : 0);
  if (
    !Number.isInteger(grams) ||
    grams < 1 ||
    !Number.isInteger(left) ||
    (open && left < 1) ||
    left + discardedGrams(waste, batch.id) > grams
  )
    return null;
  if (!open) return { ...batch, grams };
  return {
    ...batch,
    grams,
    left: change.left === undefined ? batch.left : left,
  };
}

export function recentDining(visits: Visit[], shop: string, today: string) {
  const start = offsetDate(today, -27);
  const history = visits.filter(({ date }) => date >= start && date <= today);
  return {
    start,
    recent: history.some((visit) => key(visit.shop) === key(shop)),
    reminders: reminders(history, shop),
  };
}

export function wasteWeeks(
  { waste, clear }: Pick<Space, "waste" | "clear">,
  today: string,
  count = 5,
) {
  const monday = weekStart(today);
  return Array.from({ length: count }, (_, index) => {
    const start = offsetDate(monday, -7 * index);
    const end = index === 0 ? today : offsetDate(start, 6);
    const inWeek = (date: string) => date >= start && date <= end;
    const rows = waste.filter(({ date }) => inWeek(date));
    const wasteDays = new Set(rows.map(({ date }) => date));
    const zero = new Set(
      clear.filter((date) => inWeek(date) && !wasteDays.has(date)),
    ).size;
    const days = wasteDays.size + zero;
    const elapsed =
      index === 0 ? new Date(today + "T00:00:00Z").getUTCDay() || 7 : 7;
    const grams = { unused: 0, cooked: 0, dining: 0 };
    for (const row of rows) grams[row.cause] += row.grams;
    return {
      start,
      days,
      zero,
      missing: elapsed - days,
      grams: days ? grams : null,
    };
  });
}

export function roundedPurchase(needed: number) {
  if (needed <= 0) return 0;
  const unit = needed < 500 ? 50 : 100;
  return Math.max(unit, Math.round(needed / unit) * unit);
}

export function useFirst(pantry: Pantry[]) {
  return pantry
    .filter((batch) => remainingGrams(batch) > 0)
    .sort(
      (a, b) =>
        (a.useBy ?? "9999-12-31").localeCompare(b.useBy ?? "9999-12-31") ||
        a.bought.localeCompare(b.bought),
    );
}

function groupFood<T extends { food: string }>(rows: T[]) {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const name = key(row.food);
    const group = groups.get(name);
    if (group) group.push(row);
    else groups.set(name, [row]);
  }
  return groups;
}

export function shoppingPlan(
  { pantry, waste, household }: Pick<Space, "pantry" | "waste" | "household">,
  next: Household,
  today: string,
) {
  const end = weekStart(today);
  const oldest = [
    ...pantry.map(({ bought }) => bought),
    ...waste.map(({ date }) => date),
  ].reduce((first, date) => (date < first ? date : first), end);
  const firstMonday = weekStart(oldest);
  const firstFull =
    firstMonday === oldest ? oldest : offsetDate(firstMonday, 7);
  const start = [offsetDate(end, -7 * purchaseWeeks), firstFull].sort().at(-1)!;
  const elapsedWeeks =
    (Date.parse(end) - Date.parse(start)) / (7 * 24 * 60 * 60 * 1000);
  const purchases = groupFood(
    pantry.filter(({ bought }) => bought >= start && bought < end),
  );
  const stock = groupFood(
    useFirst(pantry).filter(
      ({ bought, useBy }) =>
        bought <= today && (useBy === null || useBy >= today),
    ),
  );
  const history = groupFood(
    waste.filter(({ date }) => date >= start && date < end),
  );
  const scale =
    household.meals > 0
      ? (next.people * next.meals) / (household.people * household.meals)
      : 1;

  // Missing waste is unobserved. The deduction uses only grams actually logged.
  return [...purchases]
    .flatMap(([name, rows]) => {
      const weeks = new Set(rows.map(({ bought }) => weekStart(bought))).size;
      if (weeks < minPurchaseWeeks) return [];
      const average = sum(rows.map(({ grams }) => grams)) / elapsedWeeks;
      const unusedRows = (history.get(name) ?? []).filter(
        ({ cause }) => cause === "unused",
      );
      const unusedDays = new Set(unusedRows.map(({ date }) => date)).size;
      const unused = sum(unusedRows.map(({ grams }) => grams));
      const deduction = unusedDays >= minCauseDays ? unused / elapsedWeeks : 0;
      const atHome = sum((stock.get(name) ?? []).map(remainingGrams));
      const desired = (average - deduction) * scale;
      // Cap the change in expected use before crediting each gram of stock once.
      const adjusted = Math.max(
        average * (1 - adjustmentLimit),
        Math.min(average * (1 + adjustmentLimit), desired),
      );
      const needed = next.meals === 0 ? 0 : Math.max(0, adjusted - atHome);
      return [
        {
          name,
          food: rows[0].food,
          records: rows.length,
          weeks,
          elapsedWeeks,
          average,
          unused,
          unusedDays,
          deduction,
          atHome,
          scale,
          adjusted,
          needed,
          buy: roundedPurchase(needed),
        },
      ];
    })
    .sort((a, b) => a.food.localeCompare(b.food));
}

export function portionReminders(waste: Waste[], today: string) {
  const start = offsetDate(weekStart(today), -7 * purchaseWeeks);
  const recent = waste.filter(
    ({ date, cause }) => date >= start && date <= today && cause === "cooked",
  );
  return [...groupFood(recent).values()].flatMap((rows) => {
    const days = new Set(rows.map(({ date }) => date)).size;
    if (days < minCauseDays) return [];
    const grams = sum(rows.map((row) => row.grams));
    return [
      { food: rows[0].food, days, grams, reduce: Math.floor(grams / days / 2) },
    ];
  });
}

// Simulated household records for demo mode.
export function homeDemo(): Pick<
  Space,
  "waste" | "clear" | "pantry" | "household"
> {
  const sinceMonday = (new Date().getDay() + 6) % 7;
  const pantry: Pantry[] = [];
  const waste: Waste[] = [];
  const clear: string[] = [];
  for (let week = 4; week >= 0; week--) {
    const monday = -(sinceMonday + 7 * week);
    if (monday + 1 < 0) clear.push(day(monday + 1));
    if (monday + 3 < 0 && week <= 2) clear.push(day(monday + 3));
    pantry.push(
      {
        id: "cabbage-" + week,
        food: "Cabbage",
        grams: week ? 600 : 400,
        left: null,
        bought: day(monday),
        useBy: day(monday + 7),
        done: week ? day(monday + 6) : null,
      },
      {
        id: "eggs-" + week,
        food: "Eggs",
        grams: 300,
        left: null,
        bought: day(monday),
        useBy: day(monday + 13),
        done: week ? day(monday + 6) : null,
      },
    );
    waste.push({
      id: "unused-" + week,
      food: "Cabbage",
      grams: 35 + week * 25,
      cause: "unused",
      date: day(monday),
      note: estimatedNote,
    });
    if (monday + 2 <= 0)
      waste.push({
        id: "cooked-" + week,
        food: "Rice",
        grams: 45 + week * 30,
        cause: "cooked",
        date: day(monday + 2),
        note: estimatedNote,
      });
    if (monday + 4 <= 0)
      waste.push({
        id: "dining-" + week,
        food: "Beef noodles",
        grams: 40 + week * 20,
        cause: "dining",
        date: day(monday + 4),
        note: estimatedNote,
      });
  }
  pantry.push({
    id: "apple-today",
    food: "Apple",
    grams: 180,
    left: null,
    bought: day(),
    useBy: day(1),
    done: null,
  });
  return { pantry, waste, clear, household: { people: 4, meals: 10 } };
}
