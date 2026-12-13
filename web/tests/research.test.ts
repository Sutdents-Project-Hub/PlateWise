import { expect, test } from "vitest";
import { features, predictShare, replay } from "../src/research/predict";
import model from "../src/research/trees.json";
import report from "../src/research/report.json";
import dishes from "../src/research/dishes.json";

test("Replay all Finland predictions and independently recalculate both errors", () => {
  const { daily, flagged, mean, primary, all, cutoff } = report.fi;
  for (const day of daily) {
    expect(day.date > cutoff).toBe(true);
    expect(Math.abs(replay(day) - day.forecast)).toBeLessThan(0.0003);
  }
  for (const metrics of [primary, all]) {
    const days = daily.filter(
      (d) => metrics === all || !flagged.includes(d.date),
    );
    expect(days.length).toBe(metrics.n);
    const mae = (predict: (d: (typeof days)[number]) => number) =>
      days.reduce((s, d) => s + Math.abs(d.actual - predict(d)), 0) /
      days.length;
    expect(mae(replay)).toBeCloseTo(metrics.model, 3);
    expect(mae(() => mean)).toBeCloseTo(metrics.baseline, 3);
  }
});
test("Aggregate metrics weight each test observation equally", () => {
  for (const [overall, parts] of [
    [report.se.primary, report.se.yearly],
    [report.id.primary, report.id.folds],
  ] as const) {
    expect(parts.reduce((sum, p) => sum + p.n, 0)).toBe(overall.n);
    for (const k of ["model", "baseline"] as const)
      expect(
        parts.reduce((sum, p) => sum + p.n * p[k], 0) / overall.n,
      ).toBeCloseTo(overall[k], 3);
  }
  expect(report.se.first > report.se.cutoff).toBe(true);
});
test("The exported trees match the Python reference on the check vector", () => {
  expect(predictShare(model.check.features)).toBeCloseTo(
    model.check.prediction,
    6,
  );
  expect(() => predictShare([])).toThrow();
});
test("Photo features ignore alpha, honor row boundaries and measure change", () => {
  const black = new Uint8ClampedArray(64 * 64 * 4);
  const white = black.map((_, i) => (i % 4 === 3 ? 0 : 255));
  const x = features(black, white);
  expect(x.slice(0, 11)).toEqual([0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]);
  expect(x.slice(11, 22)).toEqual([1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  expect(x[44]).toBe(1);
  expect(
    features(
      black,
      white.map((_, i) => (Math.floor(i / 256) % 2 ? 255 : 0)),
    )[18],
  ).toBe(0);
});
test("Menu suggestions are unique and fit the dish input", () => {
  expect(new Set(dishes.map(([name]) => name)).size).toBe(500);
  expect(dishes.every(([name]) => String(name).length <= 60)).toBe(true);
});
