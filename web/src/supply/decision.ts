import { sum } from "../core";

// The shortage floor is per diner. Joint automatic-mode errors are whole grams.
export function decide(
  expected: number,
  people: number,
  errors: number[],
  floor: number,
  ratio = 4,
  batch = 500,
  unit: "grams" | "perDiner" = "perDiner",
) {
  if (
    !Number.isFinite(ratio) ||
    ratio < 1 ||
    !Number.isSafeInteger(batch) ||
    batch < 1 ||
    !Number.isSafeInteger(people) ||
    people < 1
  )
    throw new RangeError("Invalid preparation settings");
  const n = errors.length;
  if (n < 5) return null;
  const scale = unit === "grams" ? 1 : people;
  const samples = errors
    .map((e) => Math.max(0, expected + e * scale))
    .sort((a, b) => a - b);
  const quantile =
    samples[Math.min(n, Math.ceil((n + 1) * (ratio / (ratio + 1)))) - 1];
  const prepare =
    Math.ceil(Math.max(expected, quantile, floor * people) / batch) * batch;
  const radius =
    errors.map(Math.abs).sort((a, b) => a - b)[Math.ceil(0.8 * (n + 1)) - 1] *
    scale;
  return {
    prepare,
    raised: prepare > Math.ceil(Math.max(expected, quantile) / batch) * batch,
    lower: Math.max(0, Math.floor(expected - radius)),
    upper: Math.ceil(expected + radius),
    surplus: sum(samples.map((x) => Math.max(0, prepare - x))) / n,
    risk: (1 + samples.filter((x) => x > prepare).length) / (n + 1),
  };
}
