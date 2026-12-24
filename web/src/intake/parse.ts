import { day, key, reasons, space, votes, type Meal } from "../core";

// [Traditional Chinese, English], shown with t(...text).
export type Text = [string, string];
export type Unit = "g" | "kg";
export type Problem = { row: number; reasons: Text[] };
export type Result =
  | { status: "error"; error: Text }
  | { status: "unit" }
  | {
      status: "ready";
      meals: Meal[];
      dishes: number;
      pending: number;
      skipped: number;
      failed: number;
      problems: Problem[];
      ignored: string[];
      examples: boolean;
      unitNeeded: boolean;
    };

export const MAX_BYTES = 5_000_000;
export const MAX_ROWS = 20_000;
const MAX_MEALS = 5000;
const MAX_GRAMS = 100_000_000;

// Taiwanese Excel often saves CSV as Big5 rather than UTF-8.
export function decode(bytes: ArrayBuffer): string | null {
  for (const encoding of ["utf-8", "big5"]) {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      // Try the next encoding.
    }
  }
  return null;
}

// Tab wins because cells copied from a spreadsheet may contain commas.
function delimiterOf(text: string) {
  const count = { ",": 0, "\t": 0, ";": 0 };
  let quoted = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === "\n" || c === "\r")) break;
    else if (!quoted && c in count) count[c as keyof typeof count]++;
  }
  if (count["\t"]) return "\t";
  return count[";"] > count[","] ? ";" : ",";
}

export function table(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const delimiter = delimiterOf(text);
  const ends = (at: number) =>
    at >= text.length ||
    text[at] === delimiter ||
    text[at] === "\n" ||
    text[at] === "\r";
  // null when the quote does not wrap the whole cell, so it is plain text.
  function wrapped(start: number): [string, number] | null {
    let value = "";
    let from = start + 1;
    for (;;) {
      const quote = text.indexOf('"', from);
      if (quote < 0) return null;
      value += text.slice(from, quote);
      if (text[quote + 1] !== '"')
        return ends(quote + 1) ? [value, quote + 1] : null;
      value += '"';
      from = quote + 2;
    }
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  while (at < text.length) {
    const cell = text[at] === '"' ? wrapped(at) : null;
    if (cell) {
      row.push(cell[0]);
      at = cell[1];
    } else {
      const start = at;
      while (!ends(at)) at++;
      row.push(text.slice(start, at));
    }
    if (text[at] === delimiter) {
      at++;
      if (at === text.length) row.push("");
      continue;
    }
    if (text[at] === "\r") at++;
    if (text[at] === "\n") at++;
    rows.push(row);
    row = [];
  }
  if (row.length) rows.push(row);
  return rows;
}

const voteColumns = reasons.map((reason) => "meal_" + reason);
const names = {
  source: ["source"],
  date: ["lunch_date", "date", "日期", "供餐日期", "午餐日期"],
  people: ["diners", "people", "用餐人數", "人數"],
  event: ["event", "event day", "活動日", "校園活動日"],
  short: ["shortage", "缺餐", "供餐不足"],
  pending: ["weighing_pending", "待秤重"],
  action: ["intervention", "措施"],
  high: ["high_c", "最高溫"],
  rain: ["rain_mm", "雨量"],
  dish: ["menu_item", "dish", "菜名", "菜色", "菜色名稱"],
  prepared: ["prepared", "備餐", "備餐量", "備餐重量"],
  unserved: ["unserved", "未供應", "未供應量", "未供應重量", "供餐剩餘"],
  plate: ["plate waste", "plate", "餐盤剩食", "餐盤剩食量", "餐盤剩食重量"],
  total: [
    "total waste",
    "total",
    "waste",
    "leftovers",
    "剩食",
    "剩食總重",
    "剩食總量",
    "剩食重量",
    "剩食量",
    "總剩食",
    "合計",
    "廚餘",
    "廚餘量",
    "廚餘重量",
  ],
  price: ["twd_per_kg"],
  carbon: ["kgco2e_per_kg"],
} as const;
type Field = keyof typeof names | `meal_${(typeof reasons)[number]}`;
const weights = ["prepared", "unserved", "plate", "total"] as const;
const fieldOf = new Map<string, Field>([
  ...Object.entries(names).flatMap(([field, list]) =>
    list.map((name) => [name, field as Field] as const),
  ),
  ...voteColumns.map((name) => [name, name as Field] as const),
]);
const unitSuffix =
  /[\s_]*\(?\s*(公斤|千克|公克|kilograms?|grams?|kg|g|克)\s*\)?$/;

// Weight columns may carry their unit in the name.
function column(header: string): { field?: Field; unit?: Unit } {
  const name = header.normalize("NFKC").trim().toLowerCase();
  const suffix = unitSuffix.exec(name);
  const exact = fieldOf.get(name);
  if (exact) return { field: exact };
  if (!suffix) return {};
  const field = fieldOf.get(name.slice(0, suffix.index));
  if (!weights.some((w) => w === field)) return {};
  return { field, unit: /公斤|千克|^k/.test(suffix[1]) ? "kg" : "g" };
}

export function parseDate(
  value: string,
  today = day(),
): { date: string } | { error: Text; future?: boolean } {
  const text = value.normalize("NFKC").trim();
  if (/^\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*(\d{2}|\d{4})$/.test(text))
    return {
      error: [
        `日期「${text}」的月日順序不明，請改成年月日，例如 2026-12-24`,
        `Date "${text}" could be read two ways. Write year first, like 2026-12-24`,
      ],
    };
  const unreadable: { error: Text } = {
    error: [
      `無法辨識日期「${text}」，請用 2026-12-24、2026/12/24 或 115/12/24`,
      `Unreadable date "${text}". Use 2026-12-24, 2026/12/24 or 115/12/24`,
    ],
  };
  const match =
    /^(民國)?\s*(\d{2,4})\s*(?:([-/.])\s*(\d{1,2})\s*\3\s*(\d{1,2})|年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日)$/.exec(
      text,
    );
  if (!match) return unreadable;
  const [, roc, digits] = match;
  const month = Number(match[4] ?? match[6]);
  const dayOfMonth = Number(match[5] ?? match[7]);
  // Three digits are a Minguo year. Two digits need the 民國 prefix.
  if (roc ? digits.length === 4 : digits.length === 2) return unreadable;
  const year = Number(digits) + (digits.length === 4 ? 0 : 1911);
  const real = new Date(Date.UTC(year, month - 1, dayOfMonth));
  if (
    year < 1912 ||
    real.getUTCMonth() !== month - 1 ||
    real.getUTCDate() !== dayOfMonth
  )
    return unreadable;
  const date = real.toISOString().slice(0, 10);
  return date > today
    ? {
        future: true,
        error: [`日期 ${date} 晚於今天`, `Date ${date} is later than today`],
      }
    : { date };
}

// 0,015 and 000 are pieces of a decimal comma or a split thousand.
function number(text: string) {
  const value = text.normalize("NFKC").trim();
  return /^-?(([1-9]\d{0,2}(,\d{3})+|0|[1-9]\d*)(\.\d+)?|\.\d+)(e[+-]?\d+)?$/i.test(
    value,
  )
    ? Number(value.replaceAll(",", ""))
    : NaN;
}

function flag(text: string) {
  const value = text.normalize("NFKC").trim().toLowerCase();
  if (["1", "是", "有", "yes", "y", "true", "v", "✓"].includes(value))
    return true;
  if (["0", "否", "無", "no", "n", "false"].includes(value)) return false;
  return null;
}

// csv() puts ' before text a spreadsheet would run as a formula.
const unguard = (cell: string) =>
  /^'\s*[=+@-]/.test(cell) ? cell.slice(1) : cell;

type Group = {
  date: string;
  row: number;
  shared: Map<Field, number | boolean | string>;
  dishes: Meal["dishes"];
  dishNames: Set<string>;
  pending: boolean;
  bad: boolean;
  problems: Problem[];
};

const labels: Partial<Record<Field, Text>> = {
  date: ["日期", "date"],
  people: ["用餐人數", "diners"],
  event: ["活動日", "event day"],
  short: ["缺餐", "shortage"],
  pending: ["待秤重", "weighing pending"],
  action: ["措施", "intervention"],
  high: ["最高溫", "high temperature"],
  rain: ["雨量", "rainfall"],
  dish: ["菜名", "dish"],
  prepared: ["備餐", "prepared"],
  unserved: ["未供應", "unserved"],
  plate: ["餐盤剩食", "plate waste"],
  price: ["每公斤價格", "price per kg"],
  carbon: ["碳係數", "carbon factor"],
};
const label = (field: Field): Text => labels[field] ?? ["回饋票數", "votes"];

export function readLunches(
  input: string,
  options: { existing: string[]; unit?: Unit; today?: string },
): Result {
  const fail = (zh: string, en: string): Result => ({
    status: "error",
    error: [zh, en],
  });
  const tooLarge = () =>
    fail(
      `資料太大。上限為 ${MAX_ROWS.toLocaleString("en-US")} 列，請分批匯入。`,
      `Too much data. The limit is ${MAX_ROWS.toLocaleString("en-US")} rows. Import in parts.`,
    );
  if (input.length > MAX_BYTES) return tooLarge();
  // Row numbers match the spreadsheet, where row 1 holds the column names.
  // Files separated by semicolons usually write 1.25 as 1,250 or 1,25.
  const commaDecimals = delimiterOf(input.replace(/^\uFEFF/, "")) === ";";
  const unclear = (text: string) => commaDecimals && /[,，]/.test(text);
  const rows = table(input).map((cells, index) => ({
    row: index + 1,
    cells: cells.map(unguard),
  }));
  const filled = rows.filter(({ cells }) => cells.some((c) => c.trim()));
  if (filled.length < 2)
    return fail(
      "需要一列欄名和至少一列資料。",
      "Include a row of column names and at least one row of data.",
    );
  if (filled.length - 1 > MAX_ROWS) return tooLarge();
  const [head, ...body] = filled;

  const columns = new Map<Field, number>();
  const units = new Map<Field, Unit | undefined>();
  const ignored: string[] = [];
  for (const [index, header] of head.cells.entries()) {
    const { field, unit } = column(header);
    if (!field) {
      if (header.trim()) ignored.push(header.trim());
      continue;
    }
    // Several total columns are fine, since none of them is read.
    if (columns.has(field) && field !== "total")
      return fail(
        `欄位「${header.trim()}」重複，每種資料只能有一欄。`,
        `Column "${header.trim()}" repeats another column.`,
      );
    columns.set(field, index);
    units.set(field, unit);
    if (field === "total") ignored.push(header.trim());
  }
  if (
    columns.has("total") &&
    !(columns.has("unserved") && columns.has("plate"))
  )
    return fail(
      "只有剩食總重時，無法自動拆成「未供應」和「餐盤剩食」。請分成兩欄後再匯入。",
      "A single leftover total cannot be split into unserved food and plate waste. Give each its own column.",
    );
  const missing = (
    ["date", "people", "dish", "prepared", "unserved", "plate"] as const
  ).filter((field) => !columns.has(field));
  if (missing.length)
    return fail(
      `第一列找不到欄位：${missing.map((f) => label(f)[0]).join("、")}。可下載範本對照。`,
      `Missing columns in the first row: ${missing.map((f) => label(f)[1]).join(", ")}. Compare with the template.`,
    );
  const unitNeeded = (["prepared", "unserved", "plate"] as const).some(
    (field) => !units.get(field),
  );
  if (unitNeeded && !options.unit) return { status: "unit" };

  const read = (cells: string[], field: Field) => {
    const index = columns.get(field);
    return index === undefined ? "" : (cells[index] ?? "").trim();
  };
  if (body.some(({ cells }) => read(cells, "source").toLowerCase() === "demo"))
    return fail(
      "這是示範模式匯出的模擬資料，不能匯入本機資料。",
      "This file holds simulated records exported in demo mode. It cannot be imported as real data.",
    );

  const weighed = ["prepared", "unserved", "plate"] as const;
  const today = options.today ?? day();
  const groups = new Map<string, Group>();
  const problems: Problem[] = [];
  let previous: Group | null = null;

  for (const { row, cells } of body) {
    const issues: Text[] = [];
    const issue = (zh: string, en: string) => issues.push([zh, en]);
    const raw = read(cells, "date");
    const parsed = raw ? parseDate(raw, today) : null;
    if (!parsed || "error" in parsed) {
      issues.push(
        parsed
          ? parsed.error
          : [
              "缺少日期。合併儲存格請逐列填寫",
              "Missing date. Fill in every row instead of merging cells",
            ],
      );
      // A dish row with no usable date may belong to the lunch above, which
      // must then stay out rather than arrive with a dish missing.
      const people = read(cells, "people");
      if (
        previous &&
        (read(cells, "dish") || weighed.some((field) => read(cells, field))) &&
        // Rows labelled as a total or average are not dishes.
        !/計|平均|total|sum|average/i.test(raw) &&
        // A future date is readable, so that row is a lunch of its own.
        !parsed?.future &&
        (!people || number(people) === previous.shared.get("people"))
      ) {
        previous.bad = true;
        issue(
          `上一餐 ${previous.date} 一併不匯入`,
          `The lunch above (${previous.date}) is left out too`,
        );
      } else previous = null;
      problems.push({ row, reasons: issues });
      continue;
    }
    const { date } = parsed;
    let group = groups.get(date);
    if (!group) {
      group = {
        date,
        row,
        shared: new Map(),
        dishes: [],
        dishNames: new Set(),
        pending: false,
        bad: false,
        problems: [],
      };
      groups.set(date, group);
    }
    previous = group;
    // Even a blank extra cell can mean that 1,000 was split in two.
    if (cells.length > head.cells.length)
      issue(
        "儲存格比欄名多。含逗號的數字請去掉逗號，或在前後加引號",
        "More cells than column names. Remove commas from numbers or put quotes around them",
      );

    // Values that describe the lunch: blank rows follow the filled ones.
    const share = (field: Field, value: number | boolean | string) => {
      const before = group.shared.get(field);
      if (before === undefined) group.shared.set(field, value);
      else if (before !== value)
        issue(
          `同一天的${label(field)[0]}不一致`,
          `Rows for this date disagree on ${label(field)[1]}`,
        );
    };
    const bounded = (
      field: Field,
      low: number,
      high: number,
      whole = false,
    ) => {
      const text = read(cells, field);
      if (!text) return null;
      const value = unclear(text) ? NaN : number(text);
      if (value >= low && value <= high && (!whole || Number.isInteger(value)))
        return value;
      issue(
        `${label(field)[0]}「${text}」不是有效的數字`,
        `Invalid ${label(field)[1]} "${text}"`,
      );
      return null;
    };
    const people = bounded("people", 1, 50000, true);
    if (people !== null) share("people", people);
    for (const field of ["event", "short", "pending"] as const) {
      const text = read(cells, field);
      if (!text) continue;
      const value = flag(text);
      if (value === null)
        issue(
          `${label(field)[0]}「${text}」請填是或否`,
          `Enter yes or no for ${label(field)[1]}, not "${text}"`,
        );
      else share(field, value);
    }
    const action = read(cells, "action");
    if (action.length > 100)
      issue("措施超過 100 字", "Intervention is over 100 characters");
    else if (action) share("action", action);
    const high = bounded("high", -60, 60);
    if (high !== null) share("high", high);
    const rain = bounded("rain", 0, 2000);
    if (rain !== null) share("rain", rain);
    for (const reason of reasons) {
      const count = bounded(`meal_${reason}`, 0, 100000, true);
      if (count !== null) share(`meal_${reason}`, count);
    }

    const name = read(cells, "dish");
    if (!name) issue("缺少菜名", "Missing dish name");
    else if (name.length > 60)
      issue("菜名超過 60 字", "Dish name is over 60 characters");
    else if (group.dishNames.has(key(name)))
      issue(`同一餐重複菜名「${name}」`, `"${name}" appears twice this lunch`);
    group.dishNames.add(key(name));

    // null means blank, which is different from zero.
    const grams = (field: "prepared" | "unserved" | "plate") => {
      const text = read(cells, field);
      if (!text) return null;
      const scale = (units.get(field) ?? options.unit) === "kg" ? 1000 : 1;
      const value = unclear(text) ? NaN : number(text);
      const result = Math.round(value * scale);
      if (value >= 0 && result <= MAX_GRAMS) return result;
      const comma = /[,，]/.test(text);
      issue(
        `${label(field)[0]}「${text}」不是有效的重量${comma ? "。小數請用點，千分位請去掉逗號" : ""}`,
        `Invalid ${label(field)[1]} weight "${text}"${comma ? ". Write decimals with a point and drop thousands separators" : ""}`,
      );
      return NaN;
    };
    const prepared = grams("prepared");
    const unserved = grams("unserved");
    const plate = grams("plate");
    if (prepared === null || prepared === 0)
      issue("備餐量必須大於 0", "Prepared quantity must be above zero");
    else if ((unserved ?? 0) + (plate ?? 0) > prepared)
      issue(
        "未供應加餐盤剩食超過備餐量",
        "Unserved plus plate waste is more than was prepared",
      );
    if (unserved === null || plate === null) group.pending = true;

    group.dishes.push({
      name,
      // Invalid numbers only reach lunches that are already rejected.
      prepared: prepared ?? 0,
      // A pending lunch keeps what was weighed. Blanks hold a placeholder.
      unserved: unserved ?? 0,
      plate: plate ?? 0,
      price: bounded("price", 0, 100000),
      carbon: bounded("carbon", 0, 100000),
    });
    if (group.dishes.length === 31)
      issue("一餐最多 30 道菜", "A lunch holds at most 30 dishes");
    if (issues.length) {
      group.bad = true;
      group.problems.push({ row, reasons: issues });
    }
  }

  const existing = new Set(options.existing);
  const meals: Meal[] = [];
  let skipped = 0;
  let failed = 0;
  for (const group of groups.values()) {
    // Lunches already saved are never touched, so their rows do not matter.
    if (existing.has(group.date)) {
      skipped++;
      continue;
    }
    const { shared } = group;
    const problem = (zh: string, en: string) => {
      group.bad = true;
      group.problems.push({ row: group.row, reasons: [[zh, en]] });
    };
    if (!shared.has("people"))
      problem("這一餐沒有用餐人數", "No diner count for this lunch");
    if (shared.has("high") !== shared.has("rain"))
      problem(
        "最高溫與雨量需同時填寫或都留白",
        "Give both temperature and rainfall, or neither",
      );
    if (!group.bad) {
      const counts = votes();
      for (const reason of reasons)
        counts[reason] = Number(shared.get(`meal_${reason}`) ?? 0);
      const checked = space.shape.meals.element.safeParse({
        id: crypto.randomUUID(),
        date: group.date,
        people: shared.get("people"),
        event: shared.get("event") ?? false,
        short: shared.get("short") ?? false,
        action: shared.get("action") ?? "",
        votes: counts,
        pending: group.pending || shared.get("pending") === true,
        weather: shared.has("high")
          ? { high: shared.get("high"), rain: shared.get("rain") }
          : null,
        dishes: group.dishes,
      });
      if (checked.success) meals.push(checked.data);
      else problem("這一餐的資料不符合格式", "This lunch has invalid values");
    }
    if (group.bad) failed++;
    problems.push(...group.problems);
  }
  if (options.existing.length + meals.length > MAX_MEALS)
    return fail(
      `午餐紀錄最多 ${MAX_MEALS} 餐，請減少匯入範圍。`,
      `Only ${MAX_MEALS} lunches can be stored. Import a shorter period.`,
    );

  // One entry per row, in spreadsheet order.
  const byRow = new Map<number, Text[]>();
  for (const { row, reasons: list } of problems)
    byRow.set(row, [...(byRow.get(row) ?? []), ...list]);
  const dishes = meals.flatMap((m) => m.dishes);
  return {
    status: "ready",
    meals: meals.sort((a, b) => b.date.localeCompare(a.date)),
    dishes: new Set(dishes.map((d) => key(d.name))).size,
    pending: meals.filter((m) => m.pending).length,
    skipped,
    failed,
    problems: [...byRow]
      .sort(([a], [b]) => a - b)
      .map(([row, list]) => ({ row, reasons: list })),
    ignored,
    examples: dishes.some((d) => /^(範例|example)/i.test(d.name)),
    unitNeeded,
  };
}

// Grams read as kilograms are 1000 times off, which shows up per diner.
export function preparedPerDiner(meals: Meal[]) {
  const each = meals
    .map((m) => m.dishes.reduce((sum, d) => sum + d.prepared, 0) / m.people)
    .sort((a, b) => a - b);
  return {
    median: each.length ? each[Math.floor(each.length / 2)] : 0,
    odd: each.filter((grams) => grams < 20 || grams > 3000).length,
  };
}

// The two latest weekdays before today, oldest first.
function recentWeekdays() {
  const dates: string[] = [];
  for (let offset = -1; dates.length < 2; offset--)
    if (![0, 6].includes(new Date(day(offset)).getUTCDay()))
      dates.unshift(day(offset));
  return dates;
}

export function template(t: (zh: string, en: string) => string) {
  const [first, second] = recentWeekdays();
  const rice = t("範例白飯", "Example rice");
  const rows = [
    [
      t("日期", "Date"),
      t("用餐人數", "Diners"),
      t("活動日", "Event day"),
      t("菜名", "Dish"),
      t("備餐(公斤)", "Prepared (kg)"),
      t("未供應(公斤)", "Unserved (kg)"),
      t("餐盤剩食(公斤)", "Plate waste (kg)"),
    ],
    [first, "320", t("否", "no"), rice, "48", "3.5", "2.1"],
    [first, "", "", t("範例青菜", "Example greens"), "28", "0", "4.2"],
    // Blank weights show how to record a lunch that is not weighed yet.
    [second, "305", t("是", "yes"), rice, "46", "", ""],
  ];
  return "\uFEFF" + rows.map((row) => row.join(",")).join("\r\n") + "\r\n";
}
