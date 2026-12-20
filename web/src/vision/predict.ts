import catalog from "./dishes.json";
import fitted from "./head.json";

export type Head = Pick<typeof fitted, "weights" | "bias" | "radius">;
export type PickResult = {
  dish: string | null;
  share: number | null;
  low: number | null;
  high: number | null;
};
const side = 224;
const mean = [0.48145466, 0.4578275, 0.40821073],
  std = [0.26862954, 0.26130258, 0.27577711];

// Keep the whole plate. Use the same integer bins as vision_embed.py.
export function preprocess({
  data,
  width,
  height,
}: Pick<ImageData, "data" | "width" | "height">) {
  if (width < 1 || height < 1 || data.length !== 4 * width * height)
    throw Error("Invalid image");
  const tensor = new Float32Array(3 * side * side);
  for (let y = 0; y < side; y++) {
    const top = Math.floor((y * height) / side),
      bottom = Math.max(top + 1, Math.floor(((y + 1) * height) / side));
    for (let x = 0; x < side; x++) {
      const left = Math.floor((x * width) / side),
        right = Math.max(left + 1, Math.floor(((x + 1) * width) / side));
      const sum = [0, 0, 0];
      for (let i = top; i < bottom; i++)
        for (let j = left; j < right; j++) {
          const offset = (i * width + j) * 4;
          for (let c = 0; c < 3; c++) sum[c] += data[offset + c];
        }
      for (let c = 0; c < 3; c++)
        tensor[c * side * side + y * side + x] =
          (sum[c] / ((bottom - top) * (right - left) * 255) - mean[c]) / std[c];
    }
  }
  return tensor;
}

function dot(x: number[], y: number[]) {
  if (x.length !== y.length) throw Error("Invalid dimensions");
  const score = x.reduce((s, v, i) => s + v * y[i], 0);
  if (!Number.isFinite(score)) throw Error("Invalid embedding");
  return score;
}

export function normalize(x: number[]) {
  const norm = Math.sqrt(dot(x, x));
  if (!norm) throw Error("Empty embedding");
  return x.map((v) => v / norm);
}

export function interval(share: number, radius: number) {
  if (!Number.isFinite(share) || !Number.isFinite(radius) || radius < 0)
    throw Error("Invalid estimate");
  share = Math.min(1, Math.max(0, share));
  return {
    share,
    low: Math.max(0, share - radius),
    high: Math.min(1, share + radius),
  };
}

export function estimate(a: number[], b: number[], head: Head = fitted) {
  const cos = dot(a, b);
  const x = [...b.map((v, i) => v - a[i]), ...b, cos, cos * cos];
  return interval(head.bias + dot(x, head.weights), head.radius);
}

export function confident(scores: number[]) {
  return (
    scores.length >= 2 &&
    scores[0] >= catalog.minScore &&
    scores[0] - scores[1] >= catalog.gap
  );
}

const key = (s: string) => s.normalize("NFKC").trim().toLowerCase();
export function recognize(a: number[], menu: string[]) {
  const choices = new Map<number, string>();
  for (const dish of menu) {
    const i = catalog.names.findIndex((names) =>
      names.some((n) => key(n) === key(dish)),
    );
    if (i >= 0 && !choices.has(i)) choices.set(i, dish);
  }
  if (!menu.length)
    catalog.names.forEach((names, i) => choices.set(i, names[1]));
  const ranked = Array.from(choices, ([i, dish]) => ({
    dish,
    score: dot(a, catalog.vectors[i]),
  })).sort((l, r) => r.score - l.score);
  const sure =
    confident(ranked.map((r) => r.score)) &&
    (!menu.length || choices.size === new Set(menu.map(key)).size);
  return {
    score: ranked[0]?.score ?? 0,
    dish: sure ? ranked[0].dish : null,
    candidates: ranked.slice(0, 3).map((r) => r.dish),
    supported: choices.size,
  };
}
