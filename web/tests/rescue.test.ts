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
  correctCollection,
  editListing,
  listingIssues,
  nearDuplicate,
  remainingCapacity,
  reserveListing,
  restoreRescueReservations,
  splitId,
  unchecked,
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
    const result = matching(
      { meals: [], partners: [p], surplus: [equality, later] },
      now,
    );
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
      avoid: ["tfda:soy"],
      open: "02:00",
      close: "04:00",
    });
    const held = item("held", { status: "reserved", partner: p.id });
    const next = item("next", {
      allergens: ["tfda:soy"],
      checks: { ...confirmed, covered: false },
    });
    const decision = matching(
      { meals: [], partners: [p], surplus: [held, next] },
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
    const result = matching({ meals: [], partners, surplus }, now);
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
          avoid: r(3) ? [] : ["tfda:soy"],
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
          allergens: r(3) ? [] : ["tfda:soy"],
          storage: r(2) ? "hot" : "chilled",
          useBy: stamp(5 + r(100)),
          checks: { ...confirmed, labelled: !!r(5) },
        }),
      );
      const result = matching(
        { meals: [], partners, surplus: [...open, ...reserved] },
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
    const result = matching({ meals: [], partners: [p], surplus: many }, now);
    expect(result.exact).toBe(false);
    expect(result.grams).toBe(500);
    const held = item("held", { status: "reserved", partner: p.id });
    const data = { ...empty(), partners: [p], surplus: [held] };
    const rows = collect(data, held, now, 65, 7, "rest")!;
    expect(rows.map((row) => row.grams)).toEqual([65, 35]);
    expect(safetyIssues(rows[1], now)).toContain("checks");
    expect(impact(rows)).toEqual({ collected: 65, people: 7, discarded: 0 });
    expect(
      impact([...rows, item("discarded", { status: "discarded" })]).discarded,
    ).toBe(100);
    expect(collect(data, held, now + 60 * m, 65, null, "rest")).toBeNull();
    expect(collect(data, held, now, 101, null, "rest")).toBeNull();
    expect(space.safeParse({ ...empty(), ...rescueDemo(now) }).success).toBe(
      true,
    );
  });
});

describe("rescue review regressions", () => {
  it.each([
    "Peanut butter",
    "Egg",
    "蛋",
    "Soy; Milk",
    "牛奶／乳製品",
    "other:kiwi",
  ])(
    "requires review for previously unstructured allergen entry %s",
    (allergen) => {
      const p = partner("p", { avoid: ["tfda:peanuts"] });
      const row = item("row", { allergens: [allergen] });
      const data = { ...empty(), partners: [p], surplus: [row] };
      const result = matching(data, now);
      expect(result.assignment.size).toBe(0);
      expect(result.decisions.get(row.id)?.rejected[0].reasons).toEqual([
        "manual",
      ]);
      expect(reserveListing(data, row, p, now)).toBeNull();
      const reserved = reserveListing(data, row, p, now, true)!;
      const updated = { ...data, surplus: [reserved] };
      expect(collect(updated, reserved, now, 100, null, "rest")).toBeNull();
      expect(
        collect(updated, reserved, now, 100, null, "rest", true)?.[0].collected,
      ).toBe(100);
      const restored = restoreRescueReservations(updated, now);
      expect(restored.released).toBe(1);
      expect(restored.data.surplus[0].status).toBe("open");
    },
  );

  it("rejects undeclared allergens, known overlap, and unresolved restrictions from the receiving partner", () => {
    const p = partner("p", { avoid: ["tfda:eggs"] });
    const unknown = partner("unknown", { avoid: ["Eggs"] });
    const draft = item("draft", { declared: false });
    const conflict = item("conflict", { allergens: ["tfda:eggs"] });
    const data = {
      ...empty(),
      partners: [p, unknown],
      surplus: [draft, conflict],
    };
    expect(reserveListing(data, draft, p, now, true)).toBeNull();
    expect(reserveListing(data, conflict, p, now, true)).toBeNull();
    expect(reserveListing(data, conflict, unknown, now)).toBeNull();
    const held = { ...draft, status: "reserved" as const, partner: p.id };
    expect(
      collect({ ...data, surplus: [held] }, held, now, 100, null, "rest", true),
    ).toBeNull();
  });

  it("requires today's Taiwan lunch and a preparation date equal to the source", () => {
    const lunch = { ...demo().meals[0], id: "today", date: "2026-12-20" };
    const old = { ...lunch, id: "old", date: "2026-12-19" };
    const row = item("listed", { meal: lunch.id, food: lunch.dishes[0].name });
    const data = { ...empty(), meals: [lunch, old], partners: [partner("p")] };
    expect(listingIssues(data, row, now)).toBeNull();
    expect(listingIssues(data, { ...row, meal: old.id }, now)).toBe(
      "source-date",
    );
    const forged = { ...row, meal: old.id };
    expect(matching({ ...data, surplus: [forged] }, now).assignment.size).toBe(
      0,
    );
    const edge = Date.parse("2026-12-20T16:01:00Z");
    const midnight = item("edge", {
      meal: lunch.id,
      made: new Date(edge - 2 * m).toISOString(),
      useBy: new Date(edge + 60 * m).toISOString(),
    });
    expect(listingIssues(data, midnight, edge)).toBe("source-date");
    expect(listingIssues(data, midnight, edge, midnight)).toBeNull();
  });

  it("forces the lunch source for manual duplicates and flags same-name batches within an hour", () => {
    const meal = { ...demo().meals[0], date: "2026-12-20" };
    const linked = item("linked", {
      meal: meal.id,
      grams: meal.dishes[0].unserved,
    });
    const data = { ...empty(), meals: [meal], surplus: [linked] };
    expect(
      listingIssues(data, item("manual", { food: " ＲＩＣＥ " }), now),
    ).toBe("source-required");
    expect(
      listingIssues(
        data,
        item("manual", { food: "白飯" }),
        now,
        undefined,
        (term) => [term, "白飯"],
      ),
    ).toBe("source-required");
    expect(listingIssues(data, item("over", { meal: meal.id }), now)).toBe(
      "source-weight",
    );
    expect(
      nearDuplicate(data.surplus, item("another", { made: stamp(-90) })),
    ).toBe(true);
    expect(
      nearDuplicate(data.surplus, item("another", { made: stamp(-91) })),
    ).toBe(false);
    expect(nearDuplicate(data.surplus, linked)).toBe(false);
  });

  it("uses Taipei calendar days and subtracts collected grams and outstanding reservations", () => {
    const afterMidnight = Date.parse("2026-12-20T16:00:01Z");
    const p = partner("p", { capacity: 300 });
    const held = item("held", { status: "reserved", partner: p.id });
    const dayBefore = item("before", {
      status: "collected",
      partner: p.id,
      collected: 65,
      closed: new Date(afterMidnight - 2_000).toISOString(),
    });
    const today = item("today", {
      status: "collected",
      partner: p.id,
      collected: 85,
      closed: new Date(afterMidnight - 500).toISOString(),
    });
    const rows = [held, dayBefore, today];
    expect(remainingCapacity(rows, p, afterMidnight)).toBe(115);
    expect(remainingCapacity(rows, p, afterMidnight - 2_000)).toBe(135);
    const full = item("full", { grams: 301 });
    const previous = item("full-day", {
      status: "collected",
      partner: p.id,
      collected: 300,
      grams: 300,
      closed: stamp(-1),
    });
    const data = {
      ...empty(),
      partners: [p],
      surplus: [previous, full, item("new")],
    };
    expect(matching(data, now).assignment.size).toBe(0);
  });

  it("checks reservation capacity and allergens on collection and releases only invalid restored rows", () => {
    const p = partner("p", { capacity: 180, avoid: ["tfda:soy"] });
    const first = item("first", { status: "reserved", partner: p.id });
    const second = item("second", { status: "reserved", partner: p.id });
    const conflict = item("soy", {
      status: "reserved",
      partner: p.id,
      allergens: ["tfda:soy"],
    });
    const completed = item("done", {
      status: "collected",
      partner: p.id,
      collected: 50,
      closed: stamp(-1),
    });
    const data = {
      ...empty(),
      partners: [p],
      surplus: [first, second, conflict, completed],
    };
    expect(collect(data, first, now, 100, null, "rest")).toBeNull();
    expect(
      collect(
        { ...data, surplus: [conflict] },
        conflict,
        now,
        100,
        null,
        "rest",
        true,
      ),
    ).toBeNull();
    const restored = restoreRescueReservations(data, now);
    expect(restored.released).toBe(2);
    expect(restored.data.surplus.map((row) => row.status)).toEqual([
      "reserved",
      "open",
      "open",
      "collected",
    ]);
    expect(restored.data.surplus[1].partner).toBeNull();
    expect(
      collect(restored.data, first, now, 100, null, "rest"),
    ).not.toBeNull();
  });

  it("checks storage limits at exact boundaries and resets checks after safety edits", () => {
    const row = item("hot", { made: stamp(-180), useBy: stamp(60) });
    expect(safetyIssues(row, now)).toEqual([]);
    expect(safetyIssues({ ...row, useBy: stamp(61) }, now)).toContain("window");
    for (const updates of [
      { storage: "chilled" as const },
      { allergens: ["tfda:soy"] },
      { made: stamp(-60) },
      { useBy: stamp(59) },
    ]) {
      expect(editListing(row, { ...row, ...updates }).checks).toEqual(
        unchecked,
      );
    }
    expect(editListing(row, { ...row, grams: 200 }).checks).toEqual(confirmed);
  });

  it("allows same-day corrections without inventing or double counting split weight", () => {
    const p = partner("p");
    const held = item("held", { status: "reserved", partner: p.id });
    const data = { ...empty(), partners: [p], surplus: [held] };
    const rows = collect(data, held, now, 65, 0, splitId(held.id)!)!;
    const updated = { ...data, surplus: rows };
    expect(correctCollection(updated, rows[0], now, 40)?.[0].collected).toBe(
      40,
    );
    const increased = correctCollection(updated, rows[0], now, 75)!;
    expect(increased.map((row) => row.grams)).toEqual([75, 25]);
    expect(impact(increased).collected).toBe(75);
    expect(correctCollection(updated, rows[0], now, 100)).toHaveLength(1);
    expect(correctCollection(updated, rows[0], now, 101)).toBeNull();
    expect(
      correctCollection(updated, rows[0], now + 24 * 60 * m, 40),
    ).toBeNull();
    expect(
      correctCollection(
        { ...updated, surplus: [rows[0], held, rows[1]] },
        rows[0],
        now,
        101,
      ),
    ).toBeNull();
  });
});
