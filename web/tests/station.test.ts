import { expect, it, vi } from "vitest";
import { demo, space, type Reading } from "../src/core";
import { settling } from "../src/station/notes";
import {
  BAD_LINES,
  decoder,
  detector,
  parseLine,
  steady,
} from "../src/station/scale";
import {
  apply,
  confirmed,
  replaceWeight,
  unmatched,
  readings,
} from "../src/station/apply";

it.each([
  ["ST,GS,+  1.234kg", 1234, true],
  ["US,NT,-0.5 g", -1, false],
  ["1234 g", 1234, true],
  ["1 lb", 454, true],
  ["2 OZ", 57, true],
  ["-25 g", -25, true],
  ["ST,NT,0.3 KG", 300, true],
] as const)("parses %s", (line, grams, stable) =>
  expect(parseLine(line)).toEqual({ grams, stable }),
);
it.each([
  "",
  "noise123 g",
  "1.5.4",
  "1e4",
  "OL,GS,20kg",
  "123 g 4 g",
  "999999999kg",
])("rejects %s", (line) => expect(parseLine(line)).toBeNull());
it("frames partial lines and recovers after noise", () => {
  const read = decoder();
  expect(read("noise\r\nST,G")).toEqual([{ line: "noise", needsUnit: false }]);
  expect(read("S,1kg\r\n" + "x".repeat(100) + "123\n15 g\r")).toEqual([
    { grams: 1000, stable: true },
    { line: "x".repeat(97), needsUnit: false },
    { grams: 15, stable: true },
  ]);
});

const hold = (g: number, n = 16): number[] => Array(n).fill(g);
function play(values: (number | null)[], tare = 0, ms = 100, division = 1) {
  const bin = detector(tare, division);
  const added: number[] = [],
    events: string[] = [];
  values.forEach((grams, i) => {
    const step =
      grams === null
        ? bin.skip(i * ms)
        : bin.push({ grams, stable: true }, i * ms);
    added.push(...step.add);
    if (step.event) events.push(step.event);
  });
  return { bin, added, events };
}
const trace = (values: number[], tare = 0) => play(values, tare).added;
it("ignores drift, spikes and below-threshold loads", () => {
  expect(trace([...hold(0), 100, ...hold(0), ...hold(9)])).toEqual([]);
});
it("merges two quick scrapes with no intervening plateau", () => {
  expect(trace([...hold(0), 3, 4, ...hold(25, 4), ...hold(65, 30)])).toEqual([
    65,
  ]);
});
function setup(kind: Reading["kind"] = "plate") {
  const data = demo(),
    meal = data.meals[0],
    dish = meal.dishes[0];
  Object.assign(dish, { prepared: 500, plate: 20, unserved: 200 });
  data.readings = [40, 60].map((grams, i) => ({
    meal: meal.id,
    dish: dish.name,
    kind,
    id: String(i),
    grams,
    at: new Date().toISOString(),
    source: "scale",
  }));
  return {
    data,
    meal,
    dish,
    run: (s = data, sim = false) => apply(s, meal.id, dish.name, kind, sim),
  };
}
it("replaces just the target, preserving the audit trail on reapplication", () => {
  const { run, data } = setup();
  const next = space.parse(run());
  expect(next.meals[0].dishes[0]).toMatchObject({ plate: 100, unserved: 200 });
  expect(next.readings).toEqual(data.readings);
  expect(run(next)).toEqual(next);
});
it("rejects excess weight and simulated readings in live mode", () => {
  const { run, data, dish } = setup();
  dish.prepared = 250;
  expect(run()).toBe("prepared");
  dish.prepared = 300;
  data.readings[1].source = "simulated";
  expect(run()).toBe("simulated");
  expect(space.safeParse(run(data, true)).success).toBe(true);
});
it("keeps combined Rescue commitments covered", () => {
  const { run, data, dish, meal } = setup("unserved");
  data.surplus = [50, 51].map((grams, i) => ({
    id: String(i),
    meal: meal.id,
    food: dish.name,
    grams,
    storage: "hot",
    allergens: [],
    declared: true,
    made: "2026-01-01T00:00:00Z",
    useBy: "2026-01-01T01:00:00Z",
    checks: {
      unserved: true,
      temperature: true,
      covered: true,
      labelled: true,
    },
    status: "open",
    partner: null,
    collected: null,
    people: null,
    closed: null,
  }));
  expect(run()).toBe("rescue");
  data.surplus[1].grams = 50;
  expect(space.parse(run()).meals[0].dishes[0].unserved).toBe(100);
});
it("stops after a sustained removal until the new container is tared", () => {
  const { added, events, bin } = play(
    [...hold(145), ...hold(0), ...hold(300)],
    100,
  );
  expect(added).toEqual([45]);
  expect(events).toEqual(["removed"]);
  expect(bin.view().stopped).toBe(true);
});
it.each([100, 200, 500, 510, 1000, 1500, 2000])(
  "captures stable steps every %i ms across scale divisions",
  (ms) => {
    for (const tick of [1, 2, 5, 10, 20]) {
      const samples = [0, 120, 200, 400].flatMap((g) =>
        hold(g, Math.max(4, Math.ceil(1200 / ms) + 2)).map(
          (v, i) => v + (i % 2) * tick,
        ),
      );
      expect(play(samples, 0, ms, tick).added).toEqual([120, 80, 200]);
    }
  },
);
it("rejects a one second hand press before three real additions", () => {
  expect(
    trace([
      ...hold(300, 11),
      ...hold(0),
      ...hold(100),
      ...hold(200),
      ...hold(300),
    ]),
  ).toEqual([100, 100, 100]);
});
it("requires units and reports unsupported serial lines", () => {
  const read = decoder();
  expect(read("1.234\nS S 100.00 g\n1,234 g\n")).toEqual([
    { line: "1.234", needsUnit: true },
    { line: "S S 100.00 g", needsUnit: false },
    { line: "1,234 g", needsUnit: false },
  ]);
  expect(parseLine("1.234", "kg")?.grams).toBe(1234);
  expect(parseLine("1.234 g", "kg")?.grams).toBe(1);
});

it("finds renamed readings and lists only unmatched rows for this meal", () => {
  const { data, meal, dish } = setup();
  dish.name = "Brown rice";
  data.readings[0].dish = " Brown RICE ";
  expect(readings(data, meal.id, dish.name, "plate")).toEqual([
    data.readings[0],
  ]);
  expect(unmatched(data, meal.id)).toEqual([data.readings[1]]);
});
it("restores the original weight without erasing readings and reopens pending lunches", () => {
  const { data, meal, dish, run } = setup();
  const saved = space.parse(run());
  const restored = space.parse(
    replaceWeight(saved, meal.id, dish.name, "plate", dish.plate, true),
  );
  expect(restored.meals[0]).toEqual({ ...meal, pending: true });
  expect(restored.readings).toEqual(data.readings);
  expect(replaceWeight(saved, meal.id, dish.name, "plate", 301)).toBe(
    "prepared",
  );
});
it("skips lone bad lines and stops after several in a row", () => {
  const lone = play([
    ...hold(120),
    null,
    ...hold(120),
    null,
    ...hold(300),
    ...hold(600),
  ]);
  expect(lone.added).toEqual([120, 180, 300]);
  expect(lone.events).toEqual([]);
  const run = play([
    ...hold(120),
    ...Array(BAD_LINES + 3).fill(null),
    ...hold(600),
  ]);
  expect(run.added).toEqual([120]);
  expect(run.events).toEqual(["lines"]);
});
it("undoes repeated applies back to the original weight", () => {
  const first = confirmed(undefined, 0, 300, true, "a");
  const second = confirmed(first, 300, 500, false, "b");
  expect(second).toEqual({ before: 0, after: 500, pending: true, ids: "b" });
  // A value edited elsewhere becomes the new original.
  expect(confirmed(second, 450, 600, false, "c").before).toBe(450);
});

it.each([10, 15, 20, 100])(
  "stops on a settled %i g drop even if refilled",
  (delta) => {
    const run = play(
      [...hold(500), ...hold(500 - delta), ...hold(550), ...hold(670)],
      400,
    );
    expect(run.added).toEqual([100]);
    expect(run.events).toEqual(["dropped"]);
  },
);
it("does not learn a division from a spike", () => {
  expect(
    trace([...hold(500), 550, ...hold(500), ...hold(550, 45)], 400),
  ).toEqual([100, 50]);
});
it("a bad line cannot hide six seconds without valid data", () => {
  const bin = play(hold(500), 400).bin;
  bin.skip(7500);
  const steps = hold(700).map((grams, i) =>
    bin.push({ grams, stable: true }, 7600 + i * 100),
  );
  expect(steps.flatMap((s) => s.add)).toEqual([]);
  expect(steps.find((s) => s.event)?.event).toBe("moved");
});
it("delivers lines in wire order for every packet split", () => {
  const wire = "bad\nbad\n500 g\nbad\nbad\nbad\n";
  for (let i = 0; i <= wire.length; i++) {
    const read = decoder();
    const bin = detector(500);
    const order = [wire.slice(0, i), wire.slice(i)]
      .flatMap(read)
      .map((item) => {
        if ("line" in item) {
          bin.skip(0);
          return "bad";
        }
        bin.push(item, 0);
        return "ok";
      });
    expect(bin.view().stopped).toBe(false);
    expect(order).toEqual(["bad", "bad", "ok", "bad", "bad", "bad"]);
  }
});

const fakeStorage = (map: Map<string, string>) => ({
  get length() {
    return map.size;
  },
  key: (i: number) => [...map.keys()][i] ?? null,
  getItem: (k: string) => map.get(k) ?? null,
  setItem: (k: string, v: string) => void map.set(k, v),
  removeItem: (k: string) => void map.delete(k),
});
const warning = (id: string, at = 1) =>
  ({
    id,
    meal: "m0",
    dish: "Rice",
    kind: "plate",
    reason: "unsaved",
    at,
  }) as const;
it("clears demo warnings and receipts without touching live notes", async () => {
  const local = new Map<string, string>(),
    session = new Map<string, string>();
  vi.stubGlobal("localStorage", fakeStorage(local));
  vi.stubGlobal("sessionStorage", fakeStorage(session));
  try {
    const { clearNotes, writeNote, readNotes } =
      await import("../src/station/notes");
    session.set("platewise-station-demo", "{}");
    for (const demo of [true, false]) writeNote(demo, warning("a"));
    clearNotes(true);
    expect(readNotes(true)).toEqual([]);
    expect(session.size).toBe(0);
    expect(readNotes(false)).toEqual([warning("a")]);
    for (const k of local.keys()) local.set(k, "broken");
    expect(readNotes(false)).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
it("keeps each weighing's warning, even when storage is full", async () => {
  const local = new Map<string, string>(),
    session = new Map<string, string>();
  const working = fakeStorage(local);
  vi.stubGlobal("localStorage", working);
  vi.stubGlobal("sessionStorage", fakeStorage(session));
  try {
    let notes = await import("../src/station/notes");
    const ids = () => notes.readNotes(true).map((n) => n.id);
    // Two tabs weigh the same dish. Ending one leaves the other's warning.
    notes.writeNote(true, warning("a", 1));
    notes.writeNote(true, warning("b", 2));
    notes.removeNotes(true, ["b"]);
    expect(ids()).toEqual(["a"]);
    vi.stubGlobal("localStorage", {
      ...working,
      get length() {
        return local.size;
      },
      setItem() {
        throw Error("full");
      },
    });
    notes.writeNote(true, warning("c", 3));
    // A reload loses memory but still finds the warning.
    vi.resetModules();
    notes = await import("../src/station/notes");
    expect(ids()).toEqual(["a", "c"]);
    // Reviewing the older one works although nothing can be written.
    notes.removeNotes(true, ["a"]);
    expect(ids()).toEqual(["c"]);
    // Storage works again: a newer warning survives reviewing the old one.
    vi.stubGlobal("localStorage", working);
    notes.writeNote(true, warning("d", 4));
    notes.removeNotes(true, ["c"]);
    expect(ids()).toEqual(["d"]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("requires three stable readings spanning 1.2 seconds and uses the minimum", () => {
  const bin = detector(400, 20);
  const push = (grams: number, at: number, stable = true) =>
    bin.push({ grams, stable }, at);
  expect(push(500, 0).add).toEqual([]);
  expect(push(520, 1200).add).toEqual([]);
  expect(push(510, 1300).add).toEqual([100]);
  expect(push(480, 1400, false).event).toBeUndefined();
  expect(push(479, 1500, false).event).toBeUndefined();
  expect(push(510, 1600).add).toEqual([]);
  push(510, 2200);
  push(510, 2800);
  expect(push(550, 3000).add).toEqual([]);
  push(550, 3600);
  expect(push(550, 4200).add).toEqual([50]);
});
it("stops on suspicion even without another line", () => {
  expect(detector(400).tick(13000).event).toBe("moved");
  const bin = detector(400);
  bin.push({ grams: 0, stable: false }, 100);
  for (let at = 1000; at <= 10000; at += 1000)
    bin.push({ grams: 500, stable: false }, at);
  expect(bin.tick(10100).event).toBe("moved");
});
it("conserves weight on seeded noisy traces with additions, removals, swaps, bad lines and gaps", () => {
  // A near-equal swap in 3 s with no lower reading is unobservable.
  // Swaps here include an unstable dip. Check true weight at each quiet
  // endpoint, where the scale reports the exact load after noisy samples.
  let seed = 38211;
  const random = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 2 ** 32) * limit);
  };
  for (const division of [1, 2, 5, 10, 20, 50]) {
    for (let run = 0; run < 60; run++) {
      const bin = detector(400, division);
      let net = 0,
        total = 0,
        now = 0;
      function send(grams: number | null, stable = true) {
        now += 200;
        const result =
          grams === null ? bin.skip(now) : bin.push({ grams, stable }, now);
        total += result.add.reduce((a, b) => a + b, 0);
        if (total !== bin.view().level - 400) throw Error("level mismatch");
      }
      for (let i = 0; i < 15; i++) {
        const action = random(12);
        if (action === 0) now += 3100 + random(8000);
        if (action === 1) for (let j = 1 + random(6); j > 0; j--) send(null);
        if (action === 2) {
          send(0, false);
          net = random(40) * division;
        } else if (action === 3)
          net = Math.max(0, net - (1 + random(20)) * division);
        else net += (1 + random(20)) * division;
        for (let j = 0; j < 5; j++)
          send(400 + net + (random(3) - 1) * division, !!random(2));
        for (let j = 0; j < 9; j++) send(400 + net);
        const view = bin.view();
        if (!view.stopped && !view.unrecorded(400 + net))
          expect(Math.abs(total - net)).toBeLessThanOrEqual(
            Math.max(5, division),
          );
        if (view.stopped) break;
      }
    }
  }
});

it("only waits on other tabs' fresh unsaved weight", () => {
  const note = warning("a", 1000);
  expect(settling({ ...note, reason: "unsaved" }, 5000)).toBe(true);
  expect(settling({ ...note, reason: "unsaved" }, 5500)).toBe(false);
  expect(settling({ ...note, reason: "link" }, 1001)).toBe(false);
});
it("takes a tare only from readings that hold still", () => {
  const still = steady();
  const push = (grams: number, at: number) =>
    still.push({ grams, stable: true }, at);
  expect([push(0, 0), push(400, 1000), push(400, 2000)]).toEqual([
    null,
    null,
    null,
  ]);
  expect(push(400, 3000)).toBe(400);
  still.clear();
  expect(push(400, 4000)).toBeNull();
  // One reading after a silence proves nothing.
  push(400, 4100);
  expect(push(400, 7500)).toBeNull();
  push(400, 8100);
  expect(push(400, 8700)).toBe(400);
});
it("is unsure after silence or a lift, and sure again once steady", () => {
  const bin = detector(400);
  const push = (grams: number, at: number) =>
    bin.push({ grams, stable: true }, at);
  push(400, 500);
  expect(bin.view().unsure(3000)).toBe(false);
  expect(bin.view().unsure(3600)).toBe(true);
  push(100, 700);
  expect(bin.view().unsure(800)).toBe(true);
  for (const at of [900, 1500, 2200]) push(400, at);
  expect(bin.view().unsure(2300)).toBe(false);
});
it("counts as moving until the latest readings agree, even within tolerance", () => {
  const bin = detector(400);
  const push = (grams: number, at: number, stable = true) =>
    bin.push({ grams, stable }, at);
  expect(bin.view().moving(0)).toBe(true);
  for (const at of [100, 700, 1300]) push(400, at);
  expect(bin.view().moving(1400)).toBe(false);
  // An unstable flag inside the tolerance raises no warning, but still moves.
  push(402, 1500, false);
  expect(bin.view().unrecorded(402)).toBe(false);
  expect(bin.view().moving(1500)).toBe(true);
  for (const at of [1700, 2300, 2900]) push(402, at);
  expect(bin.view().moving(3000)).toBe(false);
  expect(bin.view().moving(6000)).toBe(true);
  bin.skip(3100);
  expect(bin.view().moving(3100)).toBe(true);
});
