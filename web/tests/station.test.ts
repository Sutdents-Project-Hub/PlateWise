import { expect, it } from "vitest";
import { demo, space, type Reading } from "../src/core";
import {
  BAD_LINES,
  decoder,
  detector,
  parseLine,
  type Sample,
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
  expect(read("noise\r\nST,G")).toEqual([]);
  expect(read("S,1kg\r\n" + "x".repeat(100) + "123\n15 g\r")).toEqual([
    { grams: 1000, stable: true },
    { grams: 15, stable: true },
  ]);
});

const hold = (g: number, n = 16): number[] => Array(n).fill(g);
function play(values: (number | null)[], tare = 0, ms = 100) {
  const bin = detector(tare);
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
  return { bin, added, events, asks: bin.view().asks.map((a) => a.grams) };
}
const trace = (values: number[], tare = 0) => play(values, tare).added;
it("ignores drift, spikes and below-threshold loads", () => {
  expect(trace([...hold(0), 100, ...hold(0), ...hold(9)])).toEqual([]);
  expect(
    trace(Array.from({ length: 200 }, (_, i) => Math.floor(i / 8))),
  ).toEqual([]);
});
it("merges two quick scrapes with no intervening plateau", () => {
  expect(trace([...hold(0), 3, 4, ...hold(25, 4), ...hold(65, 30)])).toEqual([
    65,
  ]);
});
it("asks about a rise after a drop instead of counting it", () => {
  const { added, asks } = play([
    ...hold(20),
    ...hold(50),
    ...hold(20),
    ...hold(50),
  ]);
  expect(added).toEqual([20, 30]);
  expect(asks).toEqual([30]);
});
it("counts a slow continuous pour once", () => {
  expect(
    trace([...Array.from({ length: 50 }, (_, i) => i * 2), ...hold(100)]),
  ).toEqual([100]);
});
it("asks again after emptying unless the food is marked as discarded", () => {
  const { bin, added } = play([...hold(180), ...hold(100)], 100);
  expect(added).toEqual([80]);
  expect(bin.view().out).toBe(80);
  expect(bin.discard()).toEqual([]);
  const more = hold(180).flatMap(
    (grams, i) => bin.push({ grams, stable: true }, 3200 + i * 100).add,
  );
  expect(more).toEqual([80]);
  expect(trace([...hold(200), ...hold(230)], 200)).toEqual([30]);
});
it("requires a fresh stable window after unstable samples or silence", () => {
  const bin = detector();
  const detect = (sample: Sample, now: number) =>
    bin.push(sample, now).add[0] ?? 0;
  for (let i = 0; i < 10; i++)
    expect(detect({ grams: 80, stable: false }, i * 100)).toBe(0);
  for (const t of [1000, 1100, 2100, 2300])
    expect(detect({ grams: 80, stable: true }, t)).toBe(0);
  expect(detect({ grams: 80, stable: true }, 2700)).toBe(0);
  expect(detect({ grams: 80, stable: true }, 3300)).toBe(80);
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
      expect(play(samples, 0, ms).added).toEqual([120, 80, 200]);
    }
  },
);
it.each([3, 8, 350])("asks after emptying to %i g", (residue) => {
  const { added, asks, bin } = play(
    [500, residue, residue + 100, residue + 200].flatMap((g) => hold(g)),
  );
  expect(added.concat(asks).reduce((x, y) => x + y)).toBe(700);
  expect(bin.view().out).toBe(500 - residue);
  const [first] = bin.view().asks;
  expect(added.concat(bin.answer(first.id, false), bin.discard())).toEqual(
    added.concat(asks),
  );
});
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
it.each([650, 900])(
  "asks on one unstable sample between a 400 g bin and a %i g bin",
  (weight) => {
    const bin = detector(400);
    const steps = [...hold(700), 0, ...hold(weight), ...hold(weight + 100)].map(
      (grams, i) => bin.push({ grams, stable: grams !== 0 }, i * 100),
    );
    expect(steps.flatMap((s) => s.add)).toEqual([300]);
    expect(steps.filter((s) => s.event).map((s) => s.event)).toEqual(["check"]);
    expect(bin.view().checking).toBe(true);
  },
);
it("requires units and reports unsupported serial lines", () => {
  const bad: unknown[] = [];
  const read = decoder("", (line, unit) => bad.push([line, unit]));
  expect(read("1.234\nS S 100.00 g\n1,234 g\n")).toEqual([]);
  expect(bad).toEqual([
    ["1.234", true],
    ["S S 100.00 g", false],
    ["1,234 g", false],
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
it("does not rebase on a brief dip", () => {
  expect(
    trace([...hold(500), ...hold(350, 5), ...hold(500), ...hold(600)]),
  ).toEqual([500, 100]);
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
it("keeps the tare after a brief touch below zero", () => {
  const { added, events } = play([
    ...hold(0),
    -12,
    -30,
    ...hold(0),
    ...hold(300),
    ...hold(600),
  ]);
  expect(added).toEqual([300, 300]);
  expect(events).toEqual([]);
});
it("holds weights until staff confirm the same bin", () => {
  const { bin, added } = play([...hold(0), -40, ...hold(300), ...hold(400)]);
  expect(added).toEqual([]);
  expect(bin.view().checking).toBe(true);
  expect(bin.sameBin()).toEqual([300, 100]);
  expect(bin.view().checking).toBe(false);
});
it("asks about the bin after a long silence", () => {
  const bin = detector(400);
  hold(700).forEach((grams, i) => bin.push({ grams, stable: true }, i * 100));
  const steps = hold(900).map((grams, i) =>
    bin.push({ grams, stable: true }, 9000 + i * 100),
  );
  expect(steps.some((s) => s.event === "check")).toBe(true);
});
it("does not count food that is taken out and put back", () => {
  const { bin, added } = play(
    [500, 350, 500, 350, 500, 350, 500].flatMap((g) => hold(g, 20)),
  );
  expect(added).toEqual([500]);
  expect(bin.view().asks.map((a) => a.grams)).toEqual([150, 150, 150]);
  for (const a of bin.view().asks) expect(bin.answer(a.id, true)).toEqual([]);
  expect(bin.view()).toMatchObject({ asks: [], out: 0 });
});
it("asks when a dip never settles before the next rise", () => {
  const { added, asks } = play([...hold(500), ...hold(350, 5), ...hold(600)]);
  expect(added).toEqual([500, 100]);
  expect(asks).toEqual([150]);
});
it("records the other rises once everything taken out is back", () => {
  const { bin } = play([500, 350, 450, 600].flatMap((g) => hold(g)));
  const [fresh, back] = bin.view().asks;
  expect([fresh.grams, back.grams]).toEqual([100, 150]);
  expect(bin.answer(back.id, true)).toEqual([100]);
});

// Random lunches. The truth is known, so each question gets a truthful answer.
// After every answer, records must match the food added within one division
// per addition.
function lunch(seed: number, kind: "calm" | "mixed" | "swap") {
  let state = seed * 2654435761;
  const rnd = () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(list: T[]) => list[int(0, list.length - 1)];
  const tick = pick([1, 2, 5, 10, 20, 2.83495, 4.53592]);
  const ms = pick([100, 200, 500, 1000, 2000]);
  const units = (g: number) => Math.round(g / tick) * tick;
  let tare = units(int(150, 900)),
    gross = tare,
    now = 0,
    bad = 0;
  const bin = detector(Math.round(tare));
  let recorded = 0,
    truth = 0,
    adds = 0,
    rise: "new" | "back" = "new",
    quiet = true,
    side = 0,
    settled = NaN;
  const log: string[] = [];
  const add = (list: number[]) => list.forEach((g) => (recorded += g));
  function read(g: number, stable = true) {
    now += ms * (0.95 + rnd() * 0.1);
    if (bad < 3 && rnd() < 0.03) {
      bad++;
      add(bin.skip(now).add);
      return;
    }
    bad = 0;
    const step = bin.push({ grams: Math.round(units(g)), stable }, now);
    add(step.add);
    if (step.event) {
      log.push(step.event);
      quiet = false;
    }
    if (bin.view().asks.length || bin.view().out) quiet = false;
  }
  function rest(seconds = 2.2 + rnd() * 3) {
    if (gross !== settled) side = pick([0, tick, -tick]);
    settled = gross;
    const n = Math.max(8, Math.ceil((seconds * 1000) / ms));
    for (let i = 0; i < n; i++) read(gross + (rnd() < 0.4 ? side : 0));
  }
  function answer() {
    for (const a of bin.view().asks) add(bin.answer(a.id, rise === "back"));
  }
  function touch() {
    rise = "back";
    const size = units(int(20, 400)) * (rnd() < 0.5 ? -1 : 1);
    const n = Math.max(1, Math.floor((300 + rnd() * 600) / ms));
    for (let i = 0; i < n; i++)
      read(Math.max(0, gross + size * (0.5 + rnd() / 2)), rnd() < 0.5);
  }
  function more(instead = 0) {
    let g = units(Math.max(int(12, 500), 2 * tick + 10));
    // Food swapped for the same weight within a second looks like a touch.
    while (Math.abs(g - instead) < 3 * tick + 20) g += units(3 * tick + 40);
    const steps = rnd() < 0.3 ? int(1, Math.min(12, g / (tick + 5))) : 1;
    for (let i = 1; i < steps; i++) read(gross + (g * i) / steps);
    gross += g;
    truth += g;
    adds++;
    rise = "new";
  }
  const check = () => {
    const v = bin.view();
    if (v.asks.length || v.checking || v.stopped) return;
    if (v.unrecorded(Math.round(gross) - tick)) return;
    expect(
      Math.abs(recorded - truth),
      JSON.stringify({ seed, kind, tick, ms, recorded, truth, log }),
    ).toBeLessThanOrEqual(Math.ceil(tick) * adds + (tick % 1 && 1));
  };
  rest();
  more();
  rest();
  more();
  rest();
  for (let i = 0; i < 8; i++) {
    const act = kind === "calm" ? pick(["add", "touch"]) : int(0, 4);
    if (act === "add" || act === 0) more();
    else if (act === "touch" || act === 1) touch();
    else if (gross - tare > 4 * tick + 40) {
      const g = units(
        int(Math.ceil(2 * tick + 15), Math.floor(gross - tare - tick)),
      );
      gross -= g;
      if (rnd() < 0.6) rest();
      else
        for (let j = 0; j < 2; j++) {
          // A dip nobody received cannot raise a question.
          bad = 3;
          read(gross);
        }
      if (act === 2) {
        gross += g;
        rise = "back";
      } else more(g);
    }
    rest();
    check();
    answer();
    check();
    expect(bin.view().checking).toBe(false);
  }
  if (kind !== "swap") return { quiet, log, bin, missed: false };
  const same = rnd() < 0.4;
  const before = gross;
  const lifted = Math.max(1, Math.floor((200 + rnd() * 2500) / ms));
  bad = 3;
  const kept = recorded;
  for (let i = 0; i < lifted; i++) {
    bad = 3;
    read(units(5) * (rnd() < 0.5 ? 1 : -1), rnd() < 0.5);
  }
  if (same) more();
  else gross = before + pick([-1, 1]) * units(int(60 + 3 * tick, 120));
  tare = 0;
  rest(12);
  const v = bin.view();
  if (same && !v.stopped) {
    if (v.checking) add(bin.sameBin());
    answer();
    check();
  }
  // Nothing from the second bin may be recorded without confirmation.
  if (!same) expect(recorded).toBe(kept);
  return { quiet, log, bin, missed: !same && !v.checking && !v.stopped };
}
it("matches random lunches without alerts when nothing is removed", () => {
  for (let seed = 1; seed <= 1500; seed++)
    expect(lunch(seed, "calm").quiet, "seed " + seed).toBe(true);
});
it("matches random lunches with removals once questions are answered", () => {
  for (let seed = 1; seed <= 1500; seed++)
    expect(lunch(seed, "mixed").log, "seed " + seed).toEqual([]);
});
it("never lets a random bin swap pass without an alert", () => {
  for (let seed = 1; seed <= 1500; seed++)
    expect(lunch(seed, "swap").missed, "seed " + seed).toBe(false);
});

it("undoes repeated applies back to the original weight", () => {
  const first = confirmed(undefined, 0, 300, true, "a");
  const second = confirmed(first, 300, 500, false, "b");
  expect(second).toEqual({ before: 0, after: 500, pending: true, ids: "b" });
  // A value edited elsewhere becomes the new original.
  expect(confirmed(second, 450, 600, false, "c").before).toBe(450);
});
