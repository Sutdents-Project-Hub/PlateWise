import type { Reading } from "../core";

export type Sample = { grams: number; stable: boolean };
export type Input = Sample & { source: Reading["source"] };
const factors = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };

export type Unit = keyof typeof factors | "";
export function parseLine(line: string, fallback: Unit = ""): Sample | null {
  const match =
    /^\s*(?:(ST|US)[, ]+)?(?:(?:GS|NT|G|N)[, ]+)?([+-]?) *(\d+(?:\.\d+)?|\.\d+) *(kg|g|lbs?|oz)?\s*$/i.exec(
      line,
    );
  if (!match || (!match[4] && !fallback)) return null;
  const unit = (match[4] || fallback)
    .toLowerCase()
    .replace(/s$/, "") as keyof typeof factors;
  const grams =
    (match[2] === "-" ? -1 : 1) * Math.round(Number(match[3]) * factors[unit]);
  return Math.abs(grams) <= 1e8
    ? { grams, stable: match[1]?.toUpperCase() !== "US" }
    : null;
}

// Discard an entire corrupt or oversized record, including its numeric suffix.
export function decoder(
  fallback: Unit = "",
  reject?: (line: string, needsUnit: boolean) => void,
) {
  let line = "";
  return (chunk: string) => {
    const out: Sample[] = [];
    for (const char of chunk) {
      if (char === "\r" || char === "\n") {
        const sample = line.length <= 96 && parseLine(line, fallback);
        if (sample) out.push(sample);
        else if (line.trim())
          reject?.(line, !fallback && !!parseLine(line, "g"));
        line = "";
      } else if (line.length <= 96) line += char;
    }
    return out;
  };
}

// A negative excursion can be the only sample between two different bins.
// Latch it even when the scale marks that sample unstable. An unobserved swap
// is indistinguishable from food, so the operator must tare after every swap.
export function detector(tare = 0, onDrop: (grams: number) => void = () => {}) {
  let level = tare,
    reference = tare,
    referenceAt = 0,
    rising = false;
  let last = -Infinity,
    removed = false;
  let low = 0,
    high = 0,
    count = 0,
    since = 0;
  const intervals: number[] = [];
  return (sample: Sample, now: number): number | null => {
    const g = sample.grams;
    if (removed || g < tare - 9) {
      removed = true;
      return null;
    }
    const gap = now - last;
    last = now;
    const sorted = [...intervals].sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length / 2)] ?? 1000;
    if (gap < 0 || gap > Math.min(3000, Math.max(600, 3 * typical))) {
      count = 0;
      reference = level;
      referenceAt = now;
      rising = false;
    }
    if (gap > 0 && gap <= 3000) {
      intervals.push(gap);
      if (intervals.length > 7) intervals.shift();
    }
    if (g <= level + 5) rising = false;
    if (g - reference >= 4 && g > level + 5) rising = true;
    if (now - referenceAt >= 500 || g < reference) {
      reference = Math.max(level, g);
      referenceAt = now;
    }
    if (!sample.stable) {
      count = 0;
      return 0;
    }
    // Accept a plateau spanning at most one 1, 2 or 5 g division. Use
    // its lower endpoint so toggling between ticks never adds a second step.
    const span = Math.max(high, g) - Math.min(low, g);
    if (!count || ![0, 1, 2, 5].includes(span)) {
      low = high = g;
      since = now;
      count = 0;
    }
    low = Math.min(low, g);
    high = Math.max(high, g);
    count++;
    if (count < 3 || now - since < 1200) return 0;
    const delta = low - level;
    if (high < level - 5) {
      level = reference = low;
      rising = false;
      onDrop(low);
      return 0;
    }
    if (!rising || delta < 10) return 0;
    level = reference = low;
    rising = false;
    return delta;
  };
}

type Port = {
  open(options: { baudRate: number }): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  close(): Promise<void>;
};
const serial = (
  globalThis.navigator as Navigator & {
    serial?: { requestPort(): Promise<Port> };
  }
)?.serial;
export const available = !!serial;
export async function listen(
  baudRate: number,
  signal: AbortSignal,
  onSample: (input: Input) => void,
  connected: () => void,
  fallback: Unit,
  reject: (line: string, needsUnit: boolean) => void,
) {
  if (
    !serial ||
    !Number.isInteger(baudRate) ||
    baudRate < 300 ||
    baudRate > 921600
  )
    throw Error();
  const port = await serial.requestPort();
  if (signal.aborted) return;
  await port.open({ baudRate });
  try {
    if (signal.aborted || !port.readable) return;
    const reader = port.readable.getReader();
    const stop = () => void reader.cancel().catch(() => {});
    signal.addEventListener("abort", stop);
    try {
      connected();
      const decode = decoder(fallback, reject),
        text = new TextDecoder();
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) break;
        for (const sample of decode(text.decode(value, { stream: true })))
          onSample({ ...sample, source: "scale" });
      }
    } finally {
      signal.removeEventListener("abort", stop);
      reader.releaseLock();
    }
  } finally {
    await port.close();
  }
}
