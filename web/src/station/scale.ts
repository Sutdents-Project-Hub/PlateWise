import type { Reading } from "../core";

export type Sample = { grams: number; stable: boolean };
export type Input = Sample & { source: Reading["source"] };
const factors = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 };

export function parseLine(line: string): Sample | null {
  const match =
    /^\s*(?:(ST|US)[, ]+)?(?:(?:GS|NT|G|N)[, ]+)?([+-]?) *(\d+(?:\.\d+)?|\.\d+) *(kg|g|lbs?|oz)?\s*$/i.exec(
      line,
    );
  if (!match) return null;
  const unit = (match[4] || "g")
    .toLowerCase()
    .replace(/s$/, "") as keyof typeof factors;
  const grams =
    (match[2] === "-" ? -1 : 1) * Math.round(Number(match[3]) * factors[unit]);
  return Math.abs(grams) <= 1e8
    ? { grams, stable: match[1]?.toUpperCase() !== "US" }
    : null;
}

// Discard an entire corrupt or oversized record, including its numeric suffix.
export function decoder() {
  let line = "";
  return (chunk: string) => {
    const out: Sample[] = [];
    for (const char of chunk) {
      if (char === "\r" || char === "\n") {
        const sample = line.length <= 96 && parseLine(line);
        if (sample) out.push(sample);
        line = "";
      } else if (line.length <= 96) line += char;
    }
    return out;
  };
}

// Require a real rise, then a 600 ms plateau. Only a stable return to tare
// rearms removal. Partial unloading cannot create another positive step.
export function detector(tare = 0) {
  let level = tare,
    anchor = tare,
    since = 0,
    count = 0,
    last = -Infinity;
  let binRemoved = false;
  let rising = false,
    reference = tare,
    start = 0;
  return (sample: Sample, now: number): number | null => {
    if (binRemoved) return null;
    const g = sample.grams;
    if (now - last > 500 || now < last) {
      count = 0;
      start = now;
      reference = level;
    }
    last = now;
    if (g <= level + 3) rising = false;
    if (g - reference >= 4 && g > level + 3) rising = true;
    if (now - start >= 500 || g < reference) {
      reference = Math.max(level, g);
      start = now;
    }
    if (!sample.stable) {
      count = 0;
      return 0;
    }
    if (!count || Math.abs(g - anchor) > 1) {
      anchor = g;
      since = now;
      count = 0;
    }
    count++;
    if (count < 3 || now - since < 600) return 0;
    if (g < tare - 9) {
      binRemoved = true;
      return null;
    }
    if (level !== tare && Math.abs(g - tare) <= 3) level = reference = tare;
    if (!rising || g - level < 10) return 0;
    const delta = g - level;
    level = g;
    reference = g;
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
      const decode = decoder(),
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
