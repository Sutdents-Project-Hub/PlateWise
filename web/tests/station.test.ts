import { expect, it } from "vitest";
import { demo, space, type Reading } from "../src/core";
import { decoder, detector, parseLine } from "../src/station/scale";
import {
  apply,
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

function trace(values: number[], tare = 0) {
  const detect = detector(tare);
  return values
    .map((grams, i) => detect({ grams, stable: true }, i * 100))
    .filter(Boolean);
}
const hold = (g: number, n = 16): number[] => Array(n).fill(g);
it("ignores drift, spikes and below-threshold loads", () => {
  expect(trace([...hold(0), 100, ...hold(0), ...hold(9)])).toEqual([]);
  expect(
    trace(Array.from({ length: 200 }, (_, i) => Math.floor(i / 8))),
  ).toEqual([]);
});
it("merges two quick scrapes with no intervening plateau", () => {
  expect(trace([...hold(25, 4), ...hold(65, 30)])).toEqual([65]);
});
it("counts consecutive stable steps and rebases after a sustained partial drop", () => {
  expect(
    trace([...hold(20), ...hold(50), ...hold(35), ...hold(50), ...hold(65)]),
  ).toEqual([20, 30, 15, 15]);
});
it("counts a slow continuous pour once", () => {
  expect(
    trace([...Array.from({ length: 50 }, (_, i) => i * 2), ...hold(100)]),
  ).toEqual([100]);
});
it("rearms after removal and supports a new bin tare", () => {
  expect(trace([...hold(180), ...hold(100), ...hold(180)], 100)).toEqual([
    80, 80,
  ]);
  expect(trace([...hold(200), ...hold(230)], 200)).toEqual([30]);
});
it("requires a fresh stable window after unstable samples or silence", () => {
  const detect = detector();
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
it("pauses after a stable negative load until the new container is tared", () => {
  const detect = detector(100);
  const events = [...hold(145), ...hold(0), ...hold(300)].map((grams, i) =>
    detect({ grams, stable: true }, i * 100),
  );
  expect(events.filter(Boolean)).toEqual([45]);
  expect(events.at(-1)).toBeNull();
});
it.each([100, 200, 500, 510, 1000, 1500, 2000])(
  "captures stable steps every %i ms across scale divisions",
  (ms) => {
    for (const tick of [1, 2, 5]) {
      const detect = detector();
      const samples = [0, 120, 200, 400].flatMap((g) =>
        hold(g, Math.max(3, Math.ceil(1200 / ms) + 1)).map(
          (v, i) => v + (i % 2) * tick,
        ),
      );
      expect(
        samples
          .map((grams, i) => detect({ grams, stable: true }, i * ms))
          .filter(Boolean),
      ).toEqual([120, 80, 200]);
    }
  },
);
it.each([3, 8, 350])(
  "rebases at %i g after emptying or partial removal",
  (residue) => {
    const drop: number[] = [];
    const detect = detector(0, (g) => drop.push(g));
    const additions = residue === 350 ? [100, 100] : [120, 200];
    const values = [
      500,
      residue,
      residue + additions[0],
      residue + additions[0] + additions[1],
    ];
    expect(
      values
        .flatMap((g) => hold(g))
        .map((grams, i) => detect({ grams, stable: true }, i * 100))
        .filter(Boolean),
    ).toEqual([500, ...additions]);
    expect(drop).toEqual([residue]);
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
it.each([650, 900])(
  "stops even on one unstable sample between a 400 g bin and a %i g bin",
  (bin) => {
    const detect = detector(400);
    const events = [...hold(700), 0, ...hold(bin), ...hold(bin + 100)].map(
      (grams, i) => detect({ grams, stable: grams !== 0 }, i * 100),
    );
    expect(events.filter(Boolean)).toEqual([300]);
    expect(events.at(-1)).toBeNull();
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
