import { day, key, sum, type Pantry, type Space, type Waste } from "./core";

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

export function addHouseholdWaste(
  data: Space,
  row: Waste,
  batchId?: string,
): Space {
  return {
    ...data,
    waste: [row, ...data.waste],
    clear: data.clear.filter((date) => date !== row.date),
    pantry: batchId
      ? data.pantry.map((item) =>
          item.id === batchId ? { ...item, done: row.date } : item,
        )
      : data.pantry,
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
    .filter(({ done }) => done === null)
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
  const start = offsetDate(end, -7 * purchaseWeeks);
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
      const average = sum(rows.map(({ grams }) => grams)) / weeks;
      const unusedRows = (history.get(name) ?? []).filter(
        ({ cause }) => cause === "unused",
      );
      const unusedDays = new Set(unusedRows.map(({ date }) => date)).size;
      const unused = sum(unusedRows.map(({ grams }) => grams));
      const deduction = unusedDays >= minCauseDays ? unused / weeks : 0;
      const atHome = sum((stock.get(name) ?? []).map(({ grams }) => grams));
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
    ({ date, cause }) => date >= start && date <= today && cause !== "unused",
  );
  return (["cooked", "dining"] as const).flatMap((cause) =>
    [
      ...groupFood(recent.filter((row) => row.cause === cause)).values(),
    ].flatMap((rows) => {
      const days = new Set(rows.map(({ date }) => date)).size;
      if (days < minCauseDays) return [];
      const grams = sum(rows.map((row) => row.grams));
      return [
        {
          cause,
          food: rows[0].food,
          days,
          grams,
          reduce: Math.floor(grams / days / 2),
        },
      ];
    }),
  );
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
    waste.push(
      {
        id: "unused-" + week,
        food: "Cabbage",
        grams: 35 + week * 25,
        cause: "unused",
        date: day(monday),
        note: estimatedNote,
      },
      {
        id: "cooked-" + week,
        food: "Rice",
        grams: 45 + week * 30,
        cause: "cooked",
        date: day(Math.min(0, monday + 2)),
        note: estimatedNote,
      },
      {
        id: "dining-" + week,
        food: "Beef noodles",
        grams: 40 + week * 20,
        cause: "dining",
        date: day(Math.min(0, monday + 4)),
        note: estimatedNote,
      },
    );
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
