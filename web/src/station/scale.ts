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
type Line = Sample | { line: string; needsUnit: boolean };
export function decoder(fallback: Unit = "") {
  let line = "";
  return (chunk: string) => {
    const out: Line[] = [];
    for (const char of chunk) {
      if (char === "\r" || char === "\n") {
        const sample = line.length <= 96 && parseLine(line, fallback);
        if (sample) out.push(sample);
        else if (line.trim())
          out.push({ line, needsUnit: !fallback && !!parseLine(line, "g") });
        line = "";
      } else if (line.length <= 96) line += char;
    }
    return out;
  };
}

// Reports the lowest of at least three readings that hold still for 1.2 s.
// Keeps a contiguous stable suffix, with enough points for slow scales.
export function steady(division = 1) {
  let samples: { grams: number; at: number }[] = [];
  return {
    clear: () => void (samples = []),
    push({ grams, stable }: Sample, now: number): number | null {
      if (!stable) {
        samples = [];
        return null;
      }
      // Silence says nothing about the weight, so start over.
      const last = samples.at(-1);
      if (last && now - last.at > 3000) samples = [];
      samples.push({ grams, at: now });
      while (samples.length > 3 && now - samples[1].at >= 1200) samples.shift();
      let low = grams,
        high = grams;
      for (let i = samples.length - 2; i >= 0; i--) {
        const g = samples[i].grams;
        if (Math.max(high, g) - Math.min(low, g) > Math.max(2, division)) {
          samples = samples.slice(i + 1);
          break;
        }
        low = Math.min(low, g);
        high = Math.max(high, g);
      }
      return samples.length < 3 || now - samples[0].at < 1200 ? null : low;
    },
  };
}

export type Step = {
  add: number[];
  event?: "dropped" | "moved" | "removed" | "lines";
};
export const BAD_LINES = 5;

export function detector(tare = 0, division = 1, started = 0) {
  const tolerance = Math.max(5, division),
    threshold = Math.max(10, division + 1);
  let level = tare,
    last = started,
    bad = 0,
    stopped = false,
    settled = false;
  let suspect: number | null = null,
    below: number | null = null;
  const still = steady(division);
  function stop(event: NonNullable<Step["event"]>): Step {
    stopped = true;
    return { add: [], event };
  }
  function tick(now: number): Step {
    if (stopped) return { add: [] };
    if (now - last > 3000) {
      suspect ??= last + 3000;
      still.clear();
      settled = false;
      below = null;
    }
    if (suspect !== null && now - suspect >= 10000) return stop("moved");
    return { add: [] };
  }
  function push({ grams, stable }: Sample, now: number): Step {
    const step = tick(now);
    if (stopped) return step;
    last = now;
    bad = 0;
    if (grams < tare - tolerance) {
      below ??= now;
      if (now - below >= 1200) return stop("removed");
    } else below = null;
    if (level - grams >= threshold) suspect ??= now;
    const low = still.push({ grams, stable }, now);
    settled = low !== null;
    if (low === null) return step;
    const delta = low - level;
    if (delta < -tolerance) return stop("dropped");
    if (suspect !== null && delta > tolerance) return stop("moved");
    suspect = null;
    if (delta < threshold) return step;
    level = low;
    return { add: [delta] };
  }
  return {
    push,
    tick,
    skip(now: number): Step {
      const step = tick(now);
      if (stopped) return step;
      still.clear();
      settled = false;
      return ++bad >= BAD_LINES ? stop("lines") : step;
    },
    view: () => ({
      level,
      stopped,
      unrecorded: (grams: number) => Math.abs(grams - level) > tolerance,
      // Something may have changed while the scale was silent or lifted.
      unsure: (now: number) => suspect !== null || now - last > 3000,
      // The latest readings do not yet agree on a weight.
      moving: (now: number) =>
        !settled || suspect !== null || now - last > 3000,
    }),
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
      const decode = decoder(fallback),
        text = new TextDecoder();
      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) break;
        for (const item of decode(text.decode(value, { stream: true }))) {
          if ("line" in item) reject(item.line, item.needsUnit);
          else onSample({ ...item, source: "scale" });
        }
      }
    } finally {
      signal.removeEventListener("abort", stop);
      reader.releaseLock();
    }
  } finally {
    await port.close();
  }
}
