import report from "./report.json";
import model from "./trees.json";

export function replay(day: { date: string; menu: number }) {
  const { intercept, coefficients } = report.fi;
  const weekday = new Date(day.date + "T00:00:00Z").getUTCDay() - 1;
  return Math.max(
    0,
    intercept + coefficients[day.menu - 1] + coefficients[25 + weekday],
  );
}

export function predictShare(features: number[], trees = model.trees) {
  if (features.length !== 45 || !features.every(Number.isFinite))
    throw Error("Invalid feature vector");
  let sum = 0;
  for (const nodes of trees) {
    let index = 0;
    for (;;) {
      const [left, right, f, value] = nodes[index];
      if (left < 0) {
        sum += value;
        break;
      }
      index = Math.fround(features[f]) <= value ? left : right;
    }
  }
  return sum / trees.length;
}

const size = 64;
function describe(p: Uint8ClampedArray) {
  const n = size * size;
  if (p.length !== 4 * n) throw Error("Expected a 64 × 64 RGBA image");
  let red = 0,
    green = 0,
    blue = 0,
    squares = 0,
    chroma = 0,
    colorful = 0,
    dark = 0,
    edge = 0,
    strong = 0,
    last = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i] / 255,
      g = p[i + 1] / 255,
      b = p[i + 2] / 255;
    const gray = (r + g + b) / 3,
      spread = Math.max(r, g, b) - Math.min(r, g, b);
    red += r;
    green += g;
    blue += b;
    squares += gray * gray;
    chroma += spread;
    if (spread > 0.15) colorful++;
    if (gray < 0.5) dark++;
    if (i % (4 * size) !== 0) {
      const diff = Math.abs(gray - last);
      edge += diff;
      if (diff > 0.12) strong++;
    }
    last = gray;
  }
  const mean = (red + green + blue) / (3 * n);
  return [
    red / n,
    green / n,
    blue / n,
    Math.sqrt(Math.max(0, squares / n - mean * mean)),
    chroma / n,
    colorful / n,
    dark / n,
    edge / (n - size),
    strong / (n - size),
    (red - green) / n,
    (green - blue) / n,
  ];
}

export function features(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  const u = describe(a),
    v = describe(b);
  let delta = 0;
  for (let i = 0; i < a.length; i++)
    if (i % 4 !== 3) delta += Math.abs(a[i] - b[i]);
  return [
    ...u,
    ...v,
    ...v.map((x, i) => x - u[i]),
    ...v.map((x, i) => (x + 0.01) / (u[i] + 0.01)),
    delta / (size * size * 3 * 255),
  ];
}

export async function pixels(file: File) {
  if (
    file.size > 12000000 ||
    !["image/png", "image/jpeg", "image/webp"].includes(file.type)
  )
    throw Error();
  const bitmap = await createImageBitmap(file, {
    resizeWidth: size,
    resizeHeight: size,
    resizeQuality: "high",
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, size, size);
    return ctx.getImageData(0, 0, size, size).data;
  } finally {
    bitmap.close();
  }
}
