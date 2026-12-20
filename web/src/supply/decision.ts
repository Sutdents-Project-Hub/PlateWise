import { sum } from "../core";

// One past lunch: how far off the headcount was, and the grams per diner.
// Headcount error stays in diners and appetite error grows with the crowd.
export type Miss = { people: number; taken: number };

// Averages leave rounding dust. Never open another batch for it.
const DUST = 1e-6;
const up = (grams: number, size: number) =>
  Math.ceil(grams / size - DUST) * size;

// The shortage floor is per diner.
export function decide(
  expected: number,
  people: number,
  errors: Miss[],
  floor: number,
  ratio = 4,
  batch = 500,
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
  const rate = expected / people;
  const samples = errors
    .map((e) => {
      const taken = Math.max(-rate, e.taken);
      const diners = Math.max(-people, e.people);
      return expected + taken * people + diners * (rate + taken);
    })
    .sort((a, b) => a - b);
  const quantile =
    samples[Math.min(n, Math.ceil(((n + 1) * ratio) / (ratio + 1))) - 1];
  const need = Math.max(expected, quantile);
  const prepare = up(Math.max(need, floor * people), batch);
  const radius = samples
    .map((x) => Math.abs(x - expected))
    .sort((a, b) => a - b)[Math.ceil(0.8 * (n + 1)) - 1];
  return {
    prepare,
    raised: prepare > up(need, batch),
    lower: Math.max(0, -up(radius - expected, 1)),
    upper: up(expected + radius, 1),
    surplus: sum(samples.map((x) => Math.max(0, prepare - x))) / n,
    risk: (1 + samples.filter((x) => x > prepare + DUST).length) / (n + 1),
  };
}
