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

export type Ask = { id: string; grams: number };
export type Step = { add: number[]; event?: "check" | "removed" | "lines" };
export const BAD_LINES = 5;

// Follows one tared container. Anything the trace cannot settle is kept as a
// question for staff: food that may have been put back, or a bin that may have
// been changed. An unobserved swap still looks like food, so staff must tare
// after every swap.
export function detector(tare = 0) {
  let level = tare,
    reference = tare,
    referenceAt = 0,
    rising = false;
  let heard = NaN,
    low = tare,
    lowSince: number | null = null,
    dipSince: number | null = null,
    doubtSince = NaN,
    dipped = false,
    fresh = true;
  let suspect = false,
    held: number[] | null = null,
    heldAsks: Ask[] = [];
  let asks: Ask[] = [],
    out = 0,
    bad = 0,
    stopped = false;
  let tick = 0,
    gap = Infinity;
  const seen = new Set<number>(),
    intervals: number[] = [];
  let recent: { g: number; at: number }[] = [];

  const margin = () => Math.max(5, tick);
  // Until finer readings appear, a small drop may be a single division.
  const slack = () => Math.max(margin(), Math.min(gap, 20));
  const enough = () => Math.max(10, tick + 1);
  const deep = (drop: number) => drop >= enough() && drop > slack();
  const still: Step = { add: [] };

  // The smallest difference seen so far bounds the scale division.
  function learn(g: number) {
    if (gap <= 1 || seen.has(g)) return;
    for (const v of seen) gap = Math.min(gap, Math.abs(v - g));
    seen.add(g);
    tick = Math.min(tick, gap + 1);
  }
  // A plateau spans at most 2 g, or one division of a coarse scale. Use the
  // lower value, so toggling never adds a step. A lone low sample can be a
  // touch or the end of a pour, so it does not decide the weight.
  function plateau() {
    if (recent.length < 3 || recent.at(-1)!.at - recent[0].at < 1200)
      return null;
    const values = recent.map((r) => r.g);
    const min = Math.min(...values),
      span = Math.max(...values) - min;
    if (span > 2 && (new Set(values).size > 2 || span > Math.min(50, gap + 1)))
      return null;
    // Only a return to an earlier value proves the size of a division.
    const turns = values.filter((v, i) => i && v !== values[i - 1]).length;
    if (span > 2 && turns > 1) tick = tick ? Math.min(tick, span) : span;
    if (span && values.indexOf(min) === values.lastIndexOf(min)) {
      if (level - min > slack()) return min + span;
      if (values[0] === min) return null;
    }
    return min;
  }
  function doubt(now: number) {
    if (!suspect) doubtSince = now;
    suspect = true;
  }
  // A bin that moved and never settles still needs an answer.
  function unsure(now: number): Step {
    if (!suspect || held || now - doubtSince < 10000) return still;
    held = [];
    return { add: [], event: "check" };
  }
  function settle(g: number): Step {
    const change = g - level;
    const touched = deep(level - low);
    if (
      !dipped &&
      change >= -slack() &&
      (change < enough() || (touched && change <= slack()))
    ) {
      // Nothing is recorded against a fresh level yet, so refine it freely.
      // Later, follow slow losses but not a toggle between two divisions.
      const fall = level - g;
      if (
        fall > Math.max(2, tick, Math.min(gap + 1, 20)) ||
        (fresh && fall > 0 && fall <= margin())
      )
        level = g;
      low = level;
      suspect = false;
      return still;
    }
    // Lifting the whole bin is not the same as taking food out of it.
    const dip = !suspect && deep(Math.min(level, g) - low);
    if (change > 0 && !suspect && !dip && !rising) return still;
    const check = suspect && !held;
    if (check) held = [];
    const base = dip ? low : level;
    const removed = level - Math.min(base, g);
    if (removed >= enough()) out += removed;
    level = low = reference = g;
    fresh = g <= base;
    rising = suspect = dipped = false;
    let rise = g - base;
    const add: number[] = [];
    if (rise >= enough()) {
      if (out >= enough()) {
        // An excess within three divisions is only rounding.
        const sure = Math.max(enough(), 3 * Math.min(gap, 20) + 1);
        const back = rise - out >= sure ? out : rise;
        (held ? heldAsks : asks).push({
          id: crypto.randomUUID(),
          grams: back,
        });
        rise -= back;
      }
      if (rise) (held ?? add).push(rise);
    }
    return check ? { add, event: "check" } : { add };
  }
  function cleared() {
    if (out >= enough()) return [];
    out = 0;
    const rest = asks.map((a) => a.grams);
    asks = [];
    return rest;
  }

  return {
    push(sample: Sample, now: number): Step {
      if (stopped) return still;
      bad = 0;
      const g = sample.grams;
      learn(g);
      const elapsed = now - heard;
      heard = now;
      if (g < tare - Math.max(9, slack())) {
        dipSince = null;
        lowSince ??= now;
        doubt(now);
        recent = [];
        if (now - lowSince < 1200) return unsure(now);
        stopped = true;
        return { add: [], event: "removed" };
      }
      lowSince = null;
      const sorted = [...intervals].sort((a, b) => a - b);
      const typical = sorted[Math.floor(sorted.length / 2)] ?? 1000;
      if (
        !(elapsed >= 0) ||
        elapsed > Math.min(3000, Math.max(600, 3 * typical))
      ) {
        recent = [];
        reference = level;
        referenceAt = now;
        rising = false;
      }
      // Nobody saw the bin during a long silence.
      if (elapsed > 3000) doubt(now);
      if (elapsed > 0 && elapsed <= 3000) {
        intervals.push(elapsed);
        if (intervals.length > 7) intervals.shift();
      }
      if (g <= level + 5) rising = false;
      if (g - reference >= 4 && g > level + 5) rising = true;
      if (now - referenceAt >= 500 || g < reference) {
        reference = Math.max(level, g);
        referenceAt = now;
      }
      low = Math.min(low, g);
      // A touch is brief. A longer dip can hide food swapped for new food.
      if (!deep(level - g)) dipSince = null;
      else if (now - (dipSince ??= now) >= 1000) dipped = true;
      if (!sample.stable) {
        recent = [];
        return unsure(now);
      }
      recent.push({ g, at: now });
      while (recent.length > 3 && now - recent[1].at >= 1200) recent.shift();
      const flat = plateau();
      return flat === null ? unsure(now) : settle(flat);
    },
    // One unreadable line is noise. Several in a row hide the bin.
    skip(now: number): Step {
      heard = now;
      if (stopped || ++bad < BAD_LINES) return still;
      stopped = true;
      return { add: [], event: "lines" };
    },
    sameBin() {
      const add = held ?? [];
      asks.push(...heldAsks);
      held = null;
      heldAsks = [];
      return add;
    },
    // Answers return the weights that are now certain to be new food.
    answer(id: string, back: boolean) {
      const ask = asks.find((a) => a.id === id);
      if (!ask) return [];
      asks = asks.filter((a) => a !== ask);
      if (!back) return [ask.grams];
      out -= ask.grams;
      return cleared();
    },
    discard() {
      out = 0;
      return cleared();
    },
    view: () => ({
      asks,
      out,
      tick,
      checking: !!held,
      stopped,
      unrecorded: (g: number) => g > level + margin(),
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
