import external from "../src/vision/external.json";
import browser from "../src/vision/browser.json";
import { test, expect, vi } from "vitest";
import {
  preprocess,
  estimate,
  interval,
  normalize,
  recognize,
  confident,
} from "../src/vision/predict";
import catalog from "../src/vision/dishes.json";
import head from "../src/vision/head.json";
import { assets, bytes } from "../src/vision/assets";
import scores from "../src/vision/scores.json";
import recognition from "../src/vision/recognition.json";

test("Integer bins average channels independently and repeat tiny images", () => {
  const data = new Uint8ClampedArray(448 * 4);
  for (let i = 0; i < 448; i++) {
    data[i * 4] = i % 2 ? 255 : 0;
    data[i * 4 + 2] = 255;
  }
  const x = preprocess({ width: 448, height: 1, data });
  const n = 224 ** 2;
  expect(x.length).toBe(3 * n);
  expect(x[n - 1]).toBeCloseTo((0.5 - 0.48145466) / 0.26862954);
  expect(x[n]).toBeCloseTo(-0.4578275 / 0.26130258);
  expect(x[3 * n - 1]).toBeCloseTo((1 - 0.40821073) / 0.27577711);
  expect(() => preprocess({ width: 1, height: 1, data })).toThrow();
});
test("The head uses signed change, after, cosine and squared cosine, with bounded intervals", () => {
  expect(normalize([3, 4])).toEqual([0.6, 0.8]);
  expect(() => normalize([0, 0])).toThrow();
  const h = {
    weights: [0.1, 0.1, 0.2, 0.3, 0.1, 0.2],
    radius: 0.25,
    bias: 0.1,
  };
  expect(estimate([1, 0], [0, 1], h).share).toBeCloseTo(0.4);
  expect(estimate([1, 0], [1, 0], h).share).toBeCloseTo(0.6);
  expect(interval(-0.2, 0.1)).toEqual({ share: 0, low: 0, high: 0.1 });
  expect(interval(1.2, 0.1)).toEqual({ share: 1, low: 0.9, high: 1 });
  expect(() => interval(NaN, 1)).toThrow();
  expect(() => estimate([1], [0])).toThrow();
  expect(head.weights.length).toBe(1026);
});
test("Keep original menu names and never broaden unsupported menus", () => {
  const rice = normalize(catalog.vectors[0]);
  expect(recognize(rice, []).dish).toBe("Rice");
  expect(recognize(rice, ["白米飯", "Apple"]).dish).toBe("白米飯");
  expect(recognize(rice, ["Apple", "Orange"]).candidates.sort()).toEqual([
    "Apple",
    "Orange",
  ]);
  expect(recognize(rice, ["Unknown"]).candidates).toEqual([]);
  expect(recognize(rice, ["Rice", "Milk", "Unknown"]).dish).toBeNull();
  expect(recognize(rice, ["Rice", "白飯"]).dish).toBeNull();
  expect(confident([0.3, 0.29])).toBe(false);
  expect(confident([0.19, 0.1])).toBe(false);
  expect(confident([0.29, 0.23])).toBe(true);
});
test("Published counts and pinned runtime agree with their denominators", () => {
  expect(bytes).toBeLessThan(100e6);
  for (const a of assets) expect(a.hash).toMatch(/^[a-f0-9]{64}$/);
  for (const model of Object.values(scores)) {
    expect(model.n).toBe(514);
    expect(model.folds).toHaveLength(5);
  }
  expect(recognition.open.classes).toBe(catalog.names.length);
  for (const r of Object.values(recognition)) {
    expect(r.n + r.unmapped).toBe(514);
    expect(r.correct).toBeLessThanOrEqual(r.accepted);
    expect(r.top1).toBeLessThanOrEqual(r.top3);
  }
});

test("Held-out Chromium estimates and the independent dish audit use the published test sizes", () => {
  expect(browser.pairs).toBe(scores.clip.n);
  expect(browser.folds).toHaveLength(5);
  expect(browser.meanGapToPython).toBeLessThan(1);
  expect(browser.shareMAE).toBeLessThan(scores.trees.mae);
  expect(browser.covered).toBeLessThanOrEqual(browser.pairs);
  for (const r of Object.values(external)) {
    expect(r.n).toBe(103);
    expect(r.correct).toBeLessThanOrEqual(r.accepted);
    expect(r.top1).toBeLessThanOrEqual(r.top3);
  }
});

test("The measured-share bands partition every outer test pair and retain large misses", () => {
  const { segments, decileTrial, n, mae, misses, covered } = scores.clip;
  const rows = Object.values(segments);
  expect(rows.map((r) => r.n)).toEqual([239, 172, 103]);
  expect(rows.reduce((sum, r) => sum + r.n, 0)).toBe(n);
  expect(rows.reduce((sum, r) => sum + r.mae * r.n, 0) / n).toBeCloseTo(mae, 8);
  expect(rows.reduce((sum, r) => sum + r.misses, 0)).toBe(misses);
  expect(rows.reduce((sum, r) => sum + r.covered, 0)).toBe(covered);
  expect(segments.middle.mae).toBeCloseTo(17.05, 2);
  expect(segments.high.bias).toBeCloseTo(-10, 2);
  expect(decileTrial.segments.middle.mae).toBeGreaterThan(segments.middle.mae);
  expect(decileTrial.segments.middle.misses).toBeGreaterThan(
    segments.middle.misses,
  );
});

test("Recognition is opt-in, shares a queue with photo pairs and retries only from cache", async () => {
  const workers: Fake[] = [];
  class Fake {
    onmessage?: (event: { data: unknown }) => void;
    postMessage = vi.fn();
    terminate = vi.fn();
    constructor() {
      workers.push(this);
    }
    emit(data: unknown) {
      this.onmessage?.({ data });
    }
  }
  vi.stubGlobal("Worker", Fake);
  try {
    const { loadModel, cancelLoad, recognise, predictPair } =
      await import("../src/vision/client");
    const frame = {} as ImageBitmap,
      menu = ["Rice", "Chicken"];
    const photos = [{} as File, {} as File] as [File, File];
    expect(await recognise(frame, menu)).toEqual({ dish: null, score: 0 });
    expect(workers).toHaveLength(0);
    loadModel(false);
    cancelLoad();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    workers[0].emit({ ready: "wasm" });
    expect((await recognise(frame, menu)).dish).toBeNull();
    loadModel(false);
    loadModel(false);
    expect(workers).toHaveLength(2);
    const first = workers[1];
    first.emit({ ready: "webgpu" });
    expect(await recognise(frame, [])).toEqual({ dish: null, score: 0 });
    const dish = recognise(frame, menu);
    const pair = predictPair(photos, menu, new AbortController().signal);
    expect(first.postMessage).toHaveBeenCalledTimes(2);
    expect(first.postMessage).toHaveBeenLastCalledWith({ image: frame, menu });
    first.emit({ error: "Device lost", retryOnCpu: true });
    const cpu = workers[2];
    expect(cpu.postMessage).toHaveBeenCalledWith({
      load: true,
      cacheOnly: true,
      wasmOnly: true,
    });
    cpu.emit({ ready: "wasm" });
    expect(cpu.postMessage).toHaveBeenLastCalledWith({ image: frame, menu });
    first.emit({ result: { dish: "Stale", score: 1 } });
    cpu.emit({ result: { dish: "Rice", score: 0.32 } });
    expect(await dish).toEqual({ dish: "Rice", score: 0.32 });
    expect(cpu.postMessage).toHaveBeenLastCalledWith({ photos, menu });
    cpu.emit({ result: { share: 0.3 } });
    expect((await pair).share).toBe(0.3);
    const cancel = new AbortController();
    const abort = predictPair(photos, menu, cancel.signal);
    const next = recognise(frame, menu);
    cancel.abort();
    await expect(abort).rejects.toMatchObject({ name: "AbortError" });
    const replacement = workers[3];
    expect(replacement.postMessage).toHaveBeenCalledWith({
      load: true,
      cacheOnly: true,
      wasmOnly: true,
    });
    replacement.emit({ ready: "wasm" });
    replacement.emit({ result: { dish: null, score: 0.18 } });
    expect((await next).dish).toBeNull();
    replacement.emit({ error: "Failed" });
    expect(await recognise(frame, menu)).toEqual({ dish: null, score: 0 });
  } finally {
    vi.unstubAllGlobals();
  }
});
