import { describe, expect, it } from "vitest";
import { csv, day, demo, empty, votes, type Meal } from "../src/core";
import {
  decode,
  MAX_BYTES,
  MAX_ROWS,
  parseDate,
  preparedPerDiner,
  readLunches,
  table,
  template,
  type Result,
  type Unit,
} from "../src/intake/parse";

const today = "2026-03-15";
const head = "日期,用餐人數,菜名,備餐(g),未供應(g),餐盤剩食(g)";

function read(text: string, existing: string[] = [], unit?: Unit) {
  return readLunches(text, { existing, unit, today });
}
function ready(result: Result) {
  if (result.status !== "ready") throw Error(JSON.stringify(result));
  return result;
}
const rows = (...lines: string[]) => ready(read([head, ...lines].join("\n")));
const failure = (result: Result) =>
  result.status === "error" ? result.error[1] : result.status;
const reasonsAt = (result: ReturnType<typeof ready>, row: number) =>
  result.problems
    .find((p) => p.row === row)
    ?.reasons.map((r) => r[1])
    .join("; ");
const withoutIds = (meals: Meal[]) =>
  meals
    .map((meal) => ({ ...meal, id: "" }))
    .sort((a, b) => a.date.localeCompare(b.date));

describe("PlateWise export", () => {
  it("imports back every field except the id", () => {
    const meal: Meal = {
      id: "one",
      date: "2026-03-02",
      people: 120,
      event: true,
      short: true,
      action: '-10% rice, then "refills"',
      pending: false,
      weather: { high: -2.5, rain: 0 },
      votes: { ...votes(), portion: 3, finished: 40 },
      dishes: [
        {
          name: "=Curry, mild",
          prepared: 12345,
          unserved: 0,
          plate: 1005,
          price: 62.5,
          carbon: null,
        },
        {
          name: "+湯\n(大)",
          prepared: 2000,
          unserved: 1,
          plate: 0,
          price: null,
          carbon: 0.00000012,
        },
        {
          name: "@home; tab\there",
          prepared: 1,
          unserved: 0,
          plate: 0,
          price: 0,
          carbon: 3,
        },
      ],
    };
    const waiting: Meal = {
      ...meal,
      id: "two",
      date: "2026-03-03",
      pending: true,
      weather: null,
      action: "",
      dishes: [{ ...meal.dishes[0], unserved: 500, plate: 0 }],
    };
    const text = csv({ ...empty(), meals: [meal, waiting] }, "live");
    const result = ready(read(text));
    expect(result.problems).toEqual([]);
    expect(result.unitNeeded).toBe(false);
    expect(result.pending).toBe(1);
    expect(withoutIds(result.meals)).toEqual(withoutIds([meal, waiting]));
  });

  it("round trips a long history", () => {
    const data = demo();
    const result = ready(
      readLunches(csv(data, "live"), { existing: [], today: day() }),
    );
    expect(withoutIds(result.meals)).toEqual(withoutIds(data.meals));
  });

  it("refuses records exported in demo mode", () => {
    expect(failure(read(csv(demo(), "demo")))).toMatch(/demo mode/);
  });
});

describe("spreadsheets", () => {
  it.each([
    ["Chinese", (zh: string) => zh],
    ["English", (_: string, en: string) => en],
  ])("reads the %s template", (_, t) => {
    const text = template(t);
    expect(text.startsWith("\uFEFF")).toBe(true);
    const result = ready(readLunches(text, { existing: [] }));
    expect(result.problems).toEqual([]);
    expect(result).toMatchObject({
      pending: 1,
      dishes: 2,
      examples: true,
      unitNeeded: false,
      ignored: [],
    });
    const [latest, earlier] = result.meals;
    expect(latest).toMatchObject({ pending: true, event: true, people: 305 });
    expect(earlier.dishes[0]).toMatchObject({
      prepared: 48000,
      unserved: 3500,
      plate: 2100,
    });
    expect(earlier.dishes[1].unserved).toBe(0);
    expect(earlier.date < latest.date && latest.date < day()).toBe(true);
  });

  it("reads English names, kilograms and tab separated cells", () => {
    const result = ready(
      read(
        "Date\tDiners\tEvent day\tDish\tPrepared (kg)\tUnserved_kg\tPlate waste （公斤）\tNote\n" +
          '2026/3/2\t1,200\tyes\tRice\t1,250.5\t1.005\t0\tok, "fine"\n',
      ),
    );
    expect(result.ignored).toEqual(["Note"]);
    expect(result.meals[0]).toMatchObject({ people: 1200, event: true });
    expect(result.meals[0].dishes[0]).toMatchObject({
      prepared: 1250500,
      unserved: 1005,
      plate: 0,
    });
  });

  it("asks for a unit instead of guessing", () => {
    const text =
      "日期,用餐人數,菜名,備餐,未供應,餐盤剩食\n2026-03-02,10,飯,5,1,1";
    expect(read(text)).toEqual({ status: "unit" });
    expect(ready(read(text, [], "kg")).meals[0].dishes[0].prepared).toBe(5000);
    expect(ready(read(text, [], "g")).meals[0].dishes[0].prepared).toBe(5);
  });

  it("flags weights that make no sense per diner", () => {
    const text =
      "日期,用餐人數,菜名,備餐,未供應,餐盤剩食\n2026-03-02,100,飯,15,1,1\n2026-03-02,,菜,10,1,1";
    const at = (unit: Unit) =>
      preparedPerDiner(ready(read(text, [], unit)).meals);
    expect(at("kg")).toEqual({ median: 250, odd: 0 });
    expect(at("g")).toEqual({ median: 0.25, odd: 1 });
    expect(preparedPerDiner([])).toEqual({ median: 0, odd: 0 });
  });

  it("refuses numbers a comma may have split or changed", () => {
    const head = "Date,Diners,Dish,Prepared (g),Unserved (g),Plate (g)";
    // 1,000 without quotes becomes 1 and 000, with a blank left over.
    for (const row of [
      "2026-03-02,100,Rice,25000,1,000,",
      "2026-03-02,100,Rice,25000,1,000",
    ]) {
      const split = ready(read(head + "\n" + row));
      expect(split.meals).toEqual([]);
      expect(split.failed).toBe(1);
    }
    const european = (weights: string) =>
      ready(
        read(
          "Date;Diners;Dish;Prepared (kg);Unserved (kg);Plate (kg)\n2026-03-02;100;Rice;" +
            weights,
        ),
      );
    expect(european("25;0,015;0,001").meals).toEqual([]);
    expect(european("25;1,250;0").meals).toEqual([]);
    expect(european("25;1.25;0").meals[0].dishes[0].unserved).toBe(1250);
  });

  it("keeps a lunch out when a row in the middle lost its date and dish", () => {
    const lost = rows(
      "2026-03-02,100,飯,25000,1000,0",
      ",,,5000,0,0",
      "2026-03-02,,湯,10000,1000,0",
    );
    expect(lost.meals).toEqual([]);
    const total = rows("2026-03-02,100,飯,25000,1000,0", "合計,,,25000,1000,0");
    expect(total.meals).toHaveLength(1);
  });

  it("accepts Minguo and slash dates", () => {
    for (const value of [
      "2026-03-02",
      "2026/3/2",
      "115/03/02",
      "115-3-2",
      "民國115/3/2",
      "民國115年3月2日",
      "2026年3月2日",
    ])
      expect(parseDate(value, today)).toEqual({ date: "2026-03-02" });
  });

  it.each([
    ["12/11/2026", /two ways/],
    ["3/2/26", /two ways/],
    ["26/3/2", /Unreadable/],
    ["2026/02/30", /Unreadable/],
    ["2026-03/02", /Unreadable/],
    ["46000", /Unreadable/],
    ["2026-03-16", /later than today/],
  ])("rejects the date %s", (value, message) => {
    const result = rows(`${value},10,Rice,100,1,1`);
    expect(result.meals).toEqual([]);
    expect(reasonsAt(result, 2)).toMatch(message);
  });

  it("decodes Big5 as well as UTF-8", () => {
    const big5 =
      "a4e9b4c12ca5cec05ca448bcc62cb5e6a6572cb3c6c05c28a4bda4e7292ca5bca8d1c0b328a4bda4e7292cc05cbd4cb3d1adb928a4bda4e7290d0a3131352f30332f30322c3330302ca5d5b6ba2c34302c322c310d0a";
    const bytes = Uint8Array.from(big5.match(/../g)!, (x) => parseInt(x, 16));
    const text = decode(bytes.buffer)!;
    expect(ready(read(text)).meals[0].dishes[0]).toMatchObject({
      name: "白飯",
      prepared: 40000,
    });
    expect(decode(new TextEncoder().encode("\uFEFF日期").buffer)).toBe("日期");
    expect(decode(new Uint8Array([0x81, 0x20]).buffer)).toBeNull();
  });

  it("handles quotes, line breaks in cells, BOM and line endings", () => {
    expect(table('\uFEFFa,b\r\n"x,""y""\r\nz",2\r\n3,\r\n')).toEqual([
      ["a", "b"],
      ['x,"y"\r\nz', "2"],
      ["3", ""],
    ]);
    expect(table("a;b\r1;2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
    // Cells copied from a spreadsheet are not always quoted.
    expect(table('a\tb\n"特製" 咖哩\t6" pan\n"open\t1')).toEqual([
      ["a", "b"],
      ['"特製" 咖哩', '6" pan'],
      ['"open', "1"],
    ]);
  });

  it("keeps blank apart from zero", () => {
    const result = rows(
      "2026-03-02,10,Rice,100,0,0",
      "2026-03-03,10,Rice,100,0,5",
      "2026-03-03,,Soup,100,,0",
    );
    expect(result.meals.map((m) => [m.date, m.pending])).toEqual([
      ["2026-03-03", true],
      ["2026-03-02", false],
    ]);
    // What was weighed in a pending lunch is kept.
    expect(result.meals[0].dishes[0].plate).toBe(5);
  });

  it("does not split a single leftover total", () => {
    expect(failure(read("日期,用餐人數,菜名,備餐(g),剩食總重(g)\n"))).toMatch(
      /at least one row/,
    );
    expect(
      failure(
        read("日期,用餐人數,菜名,備餐(g),剩食總重(g)\n2026-03-02,1,飯,5,1"),
      ),
    ).toMatch(/cannot be split/);
    // A total beside both columns is only ignored.
    const result = ready(read(head + ",合計(g)\n2026-03-02,10,Rice,100,1,1,2"));
    expect(result.ignored).toEqual(["合計(g)"]);
    expect(result.meals).toHaveLength(1);
  });

  it("names missing and repeated columns", () => {
    expect(failure(read("日期,菜名\n2026-03-02,飯"))).toMatch(
      /diners, prepared, unserved, plate waste/,
    );
    expect(failure(read(head + ",備餐(kg)\n2026-03-02,1,a,1,0,0,1"))).toMatch(
      /repeats/,
    );
  });

  it("leaves out only the lunches that have errors", () => {
    const result = rows(
      "2026-03-02,10,Rice,100,1,1",
      "2026-03-02,11,Soup,100,1,1",
      "2026-03-03,10,Rice,100,1,1",
      "2026-03-03,,ＲＩＣＥ ,100,1,1",
      "2026-03-04,10,Rice,100,60,41",
      "2026-03-05,,Rice,100,1,1",
      "2026-03-06,10,Rice,0,0,0",
      "2026-03-09,10,Rice,100,-1,abc",
      "2026-03-10,10,Rice,100,60,40",
    );
    expect(result.meals.map((m) => m.date)).toEqual(["2026-03-10"]);
    expect(result.failed).toBe(6);
    expect(result.problems.map((p) => p.row)).toEqual([3, 5, 6, 7, 8, 9]);
    expect(reasonsAt(result, 3)).toMatch(/disagree on diners/);
    expect(reasonsAt(result, 5)).toMatch(/appears twice/);
    expect(reasonsAt(result, 6)).toMatch(/more than was prepared/);
    expect(reasonsAt(result, 7)).toMatch(/No diner count/);
    expect(reasonsAt(result, 8)).toMatch(/above zero/);
    expect(reasonsAt(result, 9)).toMatch(/"-1".*"abc"/);
  });

  it("does not import a lunch that may have lost a dish row", () => {
    const result = rows(
      "2026-03-02,10,Rice,100,1,1",
      ",,Soup,100,1,1",
      ",,Greens,100,1,1",
      "2026-03-03,12,Rice,100,1,1",
      "bad date,13,Rice,100,1,1",
      "合計,,,300,3,3",
    );
    expect(result.meals.map((m) => m.date)).toEqual(["2026-03-03"]);
    expect(reasonsAt(result, 3)).toMatch(/2026-03-02.*left out/);
    expect(reasonsAt(result, 6)).not.toMatch(/left out/);
    expect(result.problems.map((p) => p.row)).toEqual([3, 4, 6, 7]);
  });

  it("skips dates already saved, without reporting their rows", () => {
    const result = ready(
      read(head + "\n2026-03-02,,Rice,0,,\n2026-03-03,10,Rice,100,1,1", [
        "2026-03-02",
      ]),
    );
    expect([result.skipped, result.failed, result.meals.length]).toEqual([
      1, 0, 1,
    ]);
    expect(result.problems).toEqual([]);
  });

  it("limits size, rows and stored lunches", () => {
    expect(failure(read("a".repeat(MAX_BYTES + 1)))).toMatch(/Too much/);
    expect(failure(read(head + "\nx".repeat(MAX_ROWS + 1)))).toMatch(
      /Too much/,
    );
    const many = Array.from({ length: 5000 }, (_, i) => "d" + i);
    expect(failure(read(head + "\n2026-03-02,10,Rice,100,1,1", many))).toMatch(
      /5000/,
    );
    const dishes = Array.from(
      { length: 31 },
      (_, i) => `2026-03-02,10,D${i},100,1,1`,
    );
    expect(reasonsAt(rows(...dishes), 32)).toMatch(/30 dishes/);
  });
});
