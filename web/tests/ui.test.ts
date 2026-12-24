import { describe, expect, it } from "vitest";
import { niceDate } from "../src/ui";

const en = (_: string, english: string) => english;
const zh = (chinese: string) => chinese;

describe("niceDate", () => {
  it("leaves an unfinished date alone instead of failing", () => {
    expect(niceDate("", en)).toBe("");
    expect(niceDate("not a date", zh)).toBe("not a date");
    expect(niceDate("2026-02-29", en)).toBe("2026-02-29");
  });

  it("keeps the calendar day and adds the year only when it differs", () => {
    expect(niceDate("2019-01-03", en)).toBe("Thu, Jan 3, 2019");
    expect(niceDate("2019-01-03", zh, false)).toBe("2019/1/3");
    const thisYear = new Date().getFullYear() + "-01-03";
    expect(niceDate(thisYear, en, false)).toBe("Jan 3");
  });
});
