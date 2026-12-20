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
  compatible,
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
  similarDishes,
  sourceReady,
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
  declared: true,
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

const mass = (rows: Surplus[]) =>
  rows.reduce(
    (sum, row) =>
      sum + (row.status === "collected" ? (row.collected ?? 0) : row.grams),
    0,
  );

describe("third rescue review", () => {
  const p = partner("p", { capacity: 10_000 });
  const collected = (grams: number) => {
    const held = item("held", {
      grams: 4000,
      status: "reserved",
      partner: p.id,
    });
    const data = { ...empty(), partners: [p], surplus: [held] };
    return {
      ...data,
      surplus: collect(data, held, now, grams, 5, splitId(held.id)!)!,
    };
  };

  it("reopens the difference when a full collection is corrected down", () => {
    const data = collected(4000);
    const rows = correctCollection(data, data.surplus[0], now, 3000)!;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ grams: 3000, collected: 3000, people: 5 });
    expect(rows[1]).toMatchObject({
      grams: 1000,
      status: "open",
      partner: null,
      collected: null,
      people: null,
      closed: null,
      checks: { ...unchecked, unserved: true },
    });
    const back = { ...data, surplus: rows };
    expect(correctCollection(back, rows[0], now, 4000)).toEqual(data.surplus);
  });

  it("merges a downward correction into the open remainder and resets its checks", () => {
    const data = collected(3000);
    data.surplus[1].checks = confirmed;
    expect(
      correctCollection(data, data.surplus[0], now, 3000)![1].checks,
    ).toEqual(confirmed);
    const rows = correctCollection(data, data.surplus[0], now, 2000)!;
    expect(rows.map((row) => row.grams)).toEqual([2000, 2000]);
    expect(safetyIssues(rows[1], now)).toContain("checks");
  });

  it.each([
    { status: "reserved" as const, partner: "p" },
    { status: "discarded" as const },
    { allergens: ["tfda:soy"] },
  ])("adds a separate remainder when the earlier one changed: %j", (fields) => {
    const data = collected(3000);
    data.surplus[1] = { ...data.surplus[1], ...fields };
    const rows = correctCollection(data, data.surplus[0], now, 2500)!;
    expect(rows).toHaveLength(3);
    expect(mass(rows)).toBe(4000);
    expect(rows).toContainEqual(data.surplus[1]);
    expect(space.safeParse({ ...data, surplus: rows }).success).toBe(true);
    const next = { ...data, surplus: rows };
    expect(mass(correctCollection(next, rows[0], now, 3000)!)).toBe(4000);
    expect(correctCollection(next, rows[0], now, 3001)).toBeNull();
  });

  it("restores weight lost by corrections saved before this fix", () => {
    const data = collected(4000);
    data.surplus[0].collected = 3000;
    expect(
      correctCollection(data, data.surplus[0], now, 3000)!.map((r) => r.grams),
    ).toEqual([3000, 1000]);
    expect(
      correctCollection(data, data.surplus[0], now, 4000)!.map((r) => r.grams),
    ).toEqual([4000]);
  });

  it("conserves weight through 300 random operation sequences", () => {
    const r = random(77);
    const done: Record<string, number> = {};
    const count = (name: string) => (done[name] = (done[name] ?? 0) + 1);
    for (let trial = 0; trial < 300; trial++) {
      const lunch = { ...demo().meals[0], id: "lunch", date: "2026-12-20" };
      const food = lunch.dishes[0].name;
      let data = {
        ...empty(),
        meals: [lunch],
        partners: [
          partner("a", { capacity: 1 + r(6000) }),
          partner("b", { capacity: 1 + r(6000) }),
        ],
      };
      let expected = 0;
      for (let step = 0; step < 40; step++) {
        const at = now + step * 1000;
        const pick = (...status: Surplus["status"][]) => {
          const rows = data.surplus.filter((row) =>
            status.includes(row.status),
          );
          return rows[r(rows.length)] as Surplus | undefined;
        };
        const swap = (row: Surplus, rows: Surplus[]) =>
          data.surplus.flatMap((x) => (x.id === row.id ? rows : [x]));
        let next: Surplus[] | null = null;
        let name = "";
        switch (r(9)) {
          case 0: {
            const linked = !r(2);
            const left = listingBudget(data, lunch.id, food);
            if (linked && !left) break;
            const row = item("t" + step, {
              meal: linked ? lunch.id : null,
              food: linked ? food : "Soup " + step,
              grams: 1 + r(linked ? left : 3000),
            });
            expect(listingIssues(data, row, at)).toBeNull();
            expected += row.grams;
            next = [row, ...data.surplus];
            name = "list";
            break;
          }
          case 1:
          case 2: {
            const row = pick("open");
            const ready = row && { ...row, checks: confirmed };
            if (!ready) break;
            const checked = { ...data, surplus: swap(row, [ready]) };
            const held = reserveListing(
              checked,
              ready,
              data.partners[r(2)],
              at,
            );
            if (held) next = swap(row, [held]);
            name = "reserve";
            break;
          }
          case 3:
          case 4: {
            const row = pick("reserved");
            if (!row) break;
            const rows = collect(
              data,
              row,
              at,
              r(2) ? row.grams : 1 + r(row.grams),
              null,
              splitId(row.id) ?? "u" + step,
            );
            if (rows) next = swap(row, rows);
            name = "collect";
            break;
          }
          case 5:
          case 6: {
            const row = pick("collected");
            if (!row) break;
            const grams = 1 + r(row.collected! * 2);
            next = correctCollection(data, row, at, grams);
            name = grams > row.collected! ? "up" : "down";
            if (grams <= row.collected!) expect(next).not.toBeNull();
            break;
          }
          case 7: {
            const row = pick("open");
            if (!row) break;
            if (r(2)) {
              expected -= row.grams;
              next = swap(row, []);
              name = "remove";
            } else {
              next = swap(row, [
                editListing(row, { ...row, allergens: ["tfda:soy"] }),
              ]);
              name = "edit";
            }
            break;
          }
          default: {
            const row = pick("open", "reserved");
            if (!row) break;
            next = swap(row, [{ ...row, status: "discarded" }]);
            name = "discard";
          }
        }
        if (!next) continue;
        count(name);
        data = { ...data, surplus: next };
        const totals = impact(next);
        const waiting = next
          .filter((x) => x.status === "open" || x.status === "reserved")
          .reduce((sum, x) => sum + x.grams, 0);
        expect(totals.collected + totals.discarded + waiting).toBe(expected);
        expect(validListingTotals(data)).toBe(true);
        for (const each of data.partners)
          expect(remainingCapacity(next, each, at)).toBeGreaterThanOrEqual(0);
      }
      expect(space.safeParse(data).success).toBe(true);
    }
    for (const name of [
      "list",
      "reserve",
      "collect",
      "up",
      "down",
      "remove",
      "edit",
      "discard",
    ])
      expect(done[name], name).toBeGreaterThan(50);
  });

  it("allows allergen corrections on a manual listing after a same-name lunch appears", () => {
    const dish = { ...demo().meals[0].dishes[0], name: "Soup", unserved: 0 };
    const meal = {
      ...demo().meals[0],
      date: "2026-12-20",
      pending: true,
      dishes: [dish],
    };
    const old = item("soup", { food: "Soup", grams: 4000 });
    const data = { ...empty(), meals: [meal], surplus: [old] };
    const peanuts = { ...old, allergens: ["tfda:peanuts"] };
    expect(listingIssues(data, peanuts, now, old)).toBeNull();
    expect(editListing(old, peanuts).checks).toEqual(unchecked);
    expect(listingIssues(data, peanuts, now)).toBe("source-required");
    expect(listingIssues(data, { ...peanuts, grams: 4001 }, now, old)).toBe(
      "source-required",
    );
    const renamed = { ...old, food: "Stew" };
    expect(listingIssues(data, old, now, renamed)).toBe("source-required");
    expect(listingIssues(data, old, now, { ...old, meal: meal.id })).toBe(
      "source-required",
    );
    expect(sourceReady(data, "Soup", now)).toBe(false);
    dish.unserved = 5000;
    expect(sourceReady(data, "Soup", now)).toBe(true);
  });

  it("compares manual food with today's lunch only when it was made today", () => {
    const meal = { ...demo().meals[0], date: "2026-12-20" };
    const data = { ...empty(), meals: [meal] };
    const frozen = item("frozen", {
      storage: "frozen",
      made: stamp(-3 * 24 * 60),
      useBy: stamp(24 * 60),
    });
    expect(listingIssues(data, frozen, now)).toBeNull();
    const today = { ...frozen, made: stamp(-30) };
    expect(listingIssues(data, today, now)).toBe("source-required");
    expect(listingIssues(data, today, now, frozen)).toBe("source-required");
  });

  it("needs manual review until an empty avoid list is confirmed", () => {
    const blank = partner("blank", { declared: undefined });
    const peanuts = item("peanuts", { allergens: ["tfda:peanuts"] });
    const data = { ...empty(), partners: [blank], surplus: [peanuts] };
    expect(
      matching(data, now).decisions.get(peanuts.id)?.rejected[0].reasons,
    ).toEqual(["manual"]);
    expect(reserveListing(data, peanuts, blank, now)).toBeNull();
    const held = reserveListing(data, peanuts, blank, now, true)!;
    const reserved = { ...data, surplus: [held] };
    expect(collect(reserved, held, now, 100, null, "rest")).toBeNull();
    expect(
      collect(reserved, held, now, 100, null, "rest", true),
    ).not.toBeNull();
    expect(restoreRescueReservations(reserved, now).released).toBe(1);
    expect(compatible(peanuts, { ...blank, declared: true }).manual).toBe(
      false,
    );
    expect(compatible(peanuts, { ...blank, avoid: ["tfda:soy"] }).manual).toBe(
      false,
    );
    expect(rescueDemo(now).partners.every((row) => row.declared)).toBe(true);
  });

  it("points out similar names without blocking the listing", () => {
    const lunch = demo().meals[0];
    const names = ["Rice", "炒高麗菜", "Tomato & egg"];
    const meal = {
      ...lunch,
      date: "2026-12-20",
      dishes: names.map((name) => ({ ...lunch.dishes[0], name })),
    };
    const data = {
      ...empty(),
      meals: [meal],
      surplus: [
        item("soup", { food: "Pumpkin soups" }),
        item("old", { food: "Miso soup", made: stamp(-2 * 24 * 60) }),
      ],
    };
    const find = (food: string) => similarDishes(data, food, now);
    expect(find("Steamed rice").lunch).toEqual(["Rice"]);
    expect(find("高麗菜").lunch).toEqual(["炒高麗菜"]);
    expect(find("Egg and tomato").lunch).toEqual(["Tomato & egg"]);
    expect(find("Pumpkin soup").listed).toEqual(["Pumpkin soups"]);
    for (const food of ["Licorice", "菜", "Braised tofu", "", "&"])
      expect(find(food)).toEqual({ lunch: [], listed: [] });
    expect(
      similarDishes(data, "蒸白飯", now, undefined, (name) =>
        name === "Rice" ? [name, "白飯"] : [name],
      ).lunch,
    ).toEqual(["Rice"]);
    expect(
      similarDishes(data, "Pumpkin soup", now, data.surplus[0]).listed,
    ).toEqual([]);
    expect(
      listingIssues(data, item("new", { food: "Steamed rice" }), now),
    ).toBeNull();
  });
});

describe("split batches", () => {
  const p = partner("p", { capacity: 1500 });
  it("keeps every partial collection correctable, however long the chain", () => {
    let data = {
      ...empty(),
      partners: [p],
      surplus: [
        item("6f0c3c52-5a47-4a7e-9b41-0d4f3a1f2b77", {
          grams: 1000,
          status: "reserved",
          partner: p.id,
        }),
      ],
    };
    for (let step = 0; step < 8; step++) {
      const held = data.surplus.find((row) => row.status === "reserved")!;
      const rows = collect(data, held, now, 100, 0, "row-" + step)!;
      data = {
        ...data,
        surplus: data.surplus.flatMap((row) => (row === held ? rows : [row])),
      };
      expect(space.safeParse(data).success).toBe(true);
      const fixed = correctCollection(data, rows[0], now, 110)!;
      expect(fixed).not.toBeNull();
      expect(mass(fixed)).toBe(1000);
      data.surplus = data.surplus.map((row) =>
        row.status === "open"
          ? { ...row, checks: confirmed, status: "reserved", partner: p.id }
          : row,
      );
    }
  });
  it("does not call the rest of a batch a duplicate, but still flags another one", () => {
    const held = item("held", {
      grams: 1400,
      status: "reserved",
      partner: p.id,
    });
    const data = { ...empty(), partners: [p], surplus: [held] };
    const [done, rest] = collect(data, held, now, 600, 0, "rest")!;
    expect(nearDuplicate([done, rest], { ...rest, grams: 700 })).toBe(false);
    const { batch, parent, ...old } = rest;
    expect([batch, parent]).toEqual(["held", "held"]);
    expect(nearDuplicate([done], { ...old, id: "held~rest" })).toBe(false);
    expect(nearDuplicate([done, rest], { ...old, id: "other" })).toBe(true);
  });
});
