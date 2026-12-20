import { describe, expect, it } from "vitest";
import {
  demo,
  empty,
  key,
  space,
  type Partner,
  type Surplus,
} from "../src/core";
import {
  bufferMinutes,
  collect,
  confirmed,
  impact,
  isOpen,
  listingBudget,
  matching,
  parseTaipei,
  rescueDemo,
  safetyIssues,
  taipeiInput,
  travelKph,
  validListingTotals,
  type Candidate,
} from "../src/rescue-core";

const now = Date.parse("2026-12-20T04:00:00Z");
const m = 60_000;
const stamp = (offset: number) => new Date(now + offset * m).toISOString();
const partner = (id: string, fields: Partial<Partner> = {}): Partner => ({
  id,
  name: id,
  kind: "community",
  km: 1,
  capacity: 500,
  storage: ["hot", "chilled"],
  open: "00:00",
  close: "00:00",
  avoid: [],
  ...fields,
});
const item = (id: string, fields: Partial<Surplus> = {}): Surplus => ({
  id,
  meal: null,
  food: "Rice",
  grams: 100,
  storage: "hot",
  allergens: [],
  declared: true,
  made: stamp(-30),
  useBy: stamp(60),
  checks: confirmed,
  status: "open",
  partner: null,
  collected: null,
  people: null,
  closed: null,
  ...fields,
});

function bruteForce(
  open: Surplus[],
  choices: Map<string, Candidate[]>,
  capacity: Map<string, number>,
) {
  let best = [0, 0];
  function enumerate(index: number, picks: (Candidate | null)[]) {
    if (index < open.length) {
      for (const choice of [null, ...(choices.get(open[index].id) ?? [])]) {
        enumerate(index + 1, [...picks, choice]);
      }
      return;
    }
    const allocated = new Map<string, number>();
    let grams = 0;
    let score = 0;
    picks.forEach((pick, i) => {
      if (!pick) return;
      allocated.set(
        pick.partner.id,
        (allocated.get(pick.partner.id) ?? 0) + open[i].grams,
      );
      grams += open[i].grams;
      score += pick.score;
    });
    if ([...allocated].some(([id, amount]) => amount > capacity.get(id)!))
      return;
    if (grams > best[0] || (grams === best[0] && score > best[1]))
      best = [grams, score];
  }
  enumerate(0, []);
  return best;
}

function random(seed: number) {
  return (max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * max);
  };
}

describe("rescue", () => {
  it("round trips Taiwan inputs independently of host zone and rejects invalid dates", () => {
    expect(parseTaipei("2026-12-20T12:00")).toBe(now);
    expect(taipeiInput(now)).toBe("2026-12-20T12:00");
    expect(taipeiInput(Date.parse("2026-12-19T19:00:00-08:00"))).toBe(
      "2026-12-20T11:00",
    );
    expect(parseTaipei("2026-02-30T12:00")).toBeNaN();
    expect(parseTaipei("2026-12-20T24:00")).toBeNaN();
  });

  it("uses half-open daily hours and handles midnight crossings", () => {
    const overnight = partner("overnight", { open: "21:00", close: "02:00" });
    for (const [time, open] of [
      ["20:59", false],
      ["21:00", true],
      ["00:00", true],
      ["01:59", true],
      ["02:00", false],
    ] as const) {
      expect(isOpen(overnight, parseTaipei("2026-12-20T" + time))).toBe(open);
    }
    expect(isOpen(partner("day", { open: "12:00", close: "12:30" }), now)).toBe(
      true,
    );
    expect(
      isOpen(partner("day", { open: "12:00", close: "12:30" }), now + 30 * m),
    ).toBe(false);
  });

  it("rejects use-by equality both now and at estimated arrival", () => {
    expect(safetyIssues(item("expired", { useBy: stamp(0) }), now)).toContain(
      "expired",
    );
    const p = partner("p", { km: 0 });
    const equality = item("boundary", { useBy: stamp(bufferMinutes) });
    const later = item("later", {
      useBy: new Date(now + bufferMinutes * m + 1).toISOString(),
    });
    const result = matching({ partners: [p], surplus: [equality, later] }, now);
    expect(result.decisions.get(equality.id)?.rejected[0].reasons).toContain(
      "travel",
    );
    expect(result.assignment.has(later.id)).toBe(true);
  });

  it("caps duplicate listings against unserved grams including closed records", () => {
    const data = demo();
    const meal = data.meals[0];
    const food = meal.dishes[0];
    data.surplus.push(
      item("a", {
        meal: meal.id,
        food: " rice ",
        grams: food.unserved - 1,
        status: "discarded",
      }),
    );
    expect(listingBudget(data, meal.id, food.name)).toBe(1);
    data.surplus.push(
      item("b", { meal: meal.id, grams: 1, partner: "p", status: "collected" }),
    );
    expect(listingBudget(data, meal.id, food.name)).toBe(0);
    expect(listingBudget(data, "unknown", food.name)).toBe(0);
    expect(food.plate).toBeGreaterThan(0);
    expect(validListingTotals(data)).toBe(true);
    food.unserved--;
    expect(validListingTotals(data)).toBe(false);
    food.unserved++;
    food.name = "Renamed dish";
    expect(validListingTotals(data)).toBe(false);
  });

  it("deducts reserved capacity and exposes multiple hard failures", () => {
    const p = partner("p", {
      capacity: 175,
      storage: ["chilled"],
      avoid: ["ＳＯＹ"],
      open: "02:00",
      close: "04:00",
    });
    const held = item("held", { status: "reserved", partner: p.id });
    const next = item("next", {
      allergens: [" soy "],
      checks: { ...confirmed, covered: false },
    });
    const decision = matching(
      { partners: [p], surplus: [held, next] },
      now,
    ).decisions.get(next.id);
    expect(decision?.choices).toEqual([]);
    expect(decision?.rejected[0].reasons).toEqual([
      "checks",
      "storage",
      "allergens",
      "hours",
      "capacity",
    ]);
  });

  it("beats an item-by-item choice when capacity is shared", () => {
    const partners = [
      partner("flex", { capacity: 100 }),
      partner("hot", { capacity: 100, storage: ["hot"], km: 3 }),
    ];
    const surplus = [
      item("early", { useBy: stamp(40) }),
      item("late", { storage: "chilled" }),
    ];
    const result = matching({ partners, surplus }, now);
    expect(result.grams).toBe(200);
    expect(result.assignment.get("early")?.partner.id).toBe("hot");
    expect(result.assignment.get("late")?.partner.id).toBe("flex");
  });

  it("matches an exhaustive oracle and preserves hard constraints in 200 seeded cases", () => {
    const r = random(2047);
    for (let trial = 0; trial < 200; trial++) {
      const partners = Array.from({ length: 1 + r(4) }, (_, i) =>
        partner("p" + i, {
          km: r(14),
          capacity: 100 + r(700),
          storage: r(3) ? ["hot", "chilled"] : ["chilled"],
          avoid: r(3) ? [] : ["Soy"],
          close: r(4) ? "00:00" : "12:30",
        }),
      );
      const reserved = partners.map((p) =>
        item("held-" + p.id, {
          grams: 1 + r(80),
          status: "reserved",
          partner: p.id,
        }),
      );
      const open = Array.from({ length: 1 + r(6) }, (_, i) =>
        item("i" + i, {
          grams: 50 + r(350),
          allergens: r(3) ? [] : ["soy"],
          storage: r(2) ? "hot" : "chilled",
          useBy: stamp(5 + r(100)),
          checks: { ...confirmed, labelled: !!r(5) },
        }),
      );
      const result = matching(
        { partners, surplus: [...open, ...reserved] },
        now,
      );
      const capacity = new Map(
        partners.map((p, i) => [p.id, p.capacity - reserved[i].grams]),
      );
      expect(result.exact).toBe(true);
      expect([result.grams, result.score]).toEqual(
        bruteForce(
          open,
          new Map([...result.decisions].map(([id, d]) => [id, d.choices])),
          capacity,
        ),
      );
      for (const row of open) {
        const pick = result.assignment.get(row.id);
        if (!pick) continue;
        const p = pick.partner;
        const eta =
          now + (Math.ceil((p.km * 60) / travelKph) + bufferMinutes) * m;
        expect(Date.parse(row.useBy)).toBeGreaterThan(eta);
        expect(p.close === "00:00" || eta < now + 30 * m).toBe(true);
        expect(p.storage).toContain(row.storage);
        expect(
          p.avoid.some((avoid) => row.allergens.map(key).includes(key(avoid))),
        ).toBe(false);
        expect(Object.values(row.checks).every(Boolean)).toBe(true);
        capacity.set(p.id, capacity.get(p.id)! - row.grams);
        expect(capacity.get(p.id)).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("keeps fallback suggestions feasible and counts actual collection and discard", () => {
    const p = partner("flex");
    const many = Array.from({ length: 13 }, (_, i) => item("i" + i));
    const result = matching({ partners: [p], surplus: many }, now);
    expect(result.exact).toBe(false);
    expect(result.grams).toBe(500);
    const held = item("held", { status: "reserved", partner: p.id });
    const rows = collect(held, now, 65, 7, "rest")!;
    expect(rows.map((row) => row.grams)).toEqual([65, 35]);
    expect(safetyIssues(rows[1], now)).toContain("checks");
    expect(impact(rows)).toEqual({ collected: 65, people: 7, discarded: 0 });
    expect(
      impact([...rows, item("discarded", { status: "discarded" })]).discarded,
    ).toBe(100);
    expect(collect(held, now + 60 * m, 65, null, "rest")).toBeNull();
    expect(collect(held, now, 101, null, "rest")).toBeNull();
    expect(space.safeParse({ ...empty(), ...rescueDemo(now) }).success).toBe(
      true,
    );
  });
});
