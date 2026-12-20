import { useSyncExternalStore } from "react";
import { available } from "./assets";
import type { PickResult } from "./predict";

type Match = { dish: string | null; score: number };
export type PairResult = PickResult & {
  candidates: string[];
  supported: number;
};
type Request =
  | { image: ImageBitmap; menu: string[] }
  | { photos: [File, File]; menu: string[] };
type Job = {
  request: Request;
  resolve: (result: Match | PairResult) => void;
  reject: (error: Error) => void;
  cleanup: () => void;
};
type State = {
  status: "idle" | "loading" | "ready" | "failed";
  progress: number;
  device: "wasm" | "webgpu" | null;
  cached: boolean;
  online: boolean;
};

let state: State = {
  status: "idle",
  progress: 0,
  device: null,
  cached: false,
  online: true,
};
const listeners = new Set<() => void>();
function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}
async function refresh() {
  const previous = state.status;
  const cached = await available().catch(() => false);
  if (state.status === previous) update({ cached });
}
function network() {
  update({ online: navigator.onLine });
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    network();
    void refresh();
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    }
  };
}
export function useModel() {
  return useSyncExternalStore(subscribe, () => state);
}

let worker: Worker | null = null;
const queue: Job[] = [];
let active: Job | undefined;

function stop(failed: boolean) {
  worker?.terminate();
  worker = null;
  active = undefined;
  for (const job of queue.splice(0)) {
    job.cleanup();
    job.reject(
      failed
        ? Error("Model unavailable")
        : new DOMException("Cancelled", "AbortError"),
    );
  }
  update({ status: failed ? "failed" : "idle", device: null, progress: 0 });
  void refresh();
}

function next() {
  if (active || state.status !== "ready" || !worker || !queue.length) return;
  active = queue[0];
  // Structured clone keeps the camera's original frame available for a CPU retry.
  try {
    worker.postMessage(active.request);
  } catch {
    finish();
  }
}

function finish(result?: Match | PairResult) {
  if (!active) return;
  const job = active;
  active = undefined;
  queue.shift();
  job.cleanup();
  if (result) job.resolve(result);
  else job.reject(Error("Inference failed"));
  next();
}

function start(wasmOnly: boolean, cacheOnly: boolean) {
  worker?.terminate();
  active = undefined;
  update({ status: "loading", progress: 0, device: null });
  try {
    const current = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    worker = current;
    current.onerror = () => {
      if (worker === current) stop(true);
    };
    current.onmessage = ({ data }) => {
      if (worker !== current) return;
      if (data.error) {
        if (data.retryOnCpu && !wasmOnly) start(true, true);
        else stop(true);
      } else if (data.ready) {
        update({
          status: "ready",
          device: data.ready,
          cached: true,
          progress: 100,
        });
        next();
      } else if (data.progress !== undefined)
        update({ progress: Math.min(100, data.progress) });
      else if (data.result) finish(data.result);
    };
    current.postMessage({ load: true, wasmOnly, cacheOnly });
  } catch {
    stop(true);
  }
}

// Only the explicit size-labelled button can authorize a network fetch.
export function loadModel(cacheOnly: boolean) {
  if (state.status === "idle" || state.status === "failed")
    start(false, cacheOnly);
}
export function cancelLoad() {
  if (state.status === "loading") stop(false);
}

function enqueue(request: Request, signal?: AbortSignal) {
  return new Promise<Match | PairResult>((resolve, reject) => {
    if (state.status !== "ready" || !worker)
      return reject(Error("Model unavailable"));
    const job: Job = {
      request,
      resolve,
      reject,
      cleanup: () => signal?.removeEventListener("abort", abort),
    };
    function abort() {
      const i = queue.indexOf(job);
      if (i >= 0) queue.splice(i, 1);
      job.cleanup();
      reject(new DOMException("Cancelled", "AbortError"));
      if (active === job) start(state.device === "wasm", true);
    }
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort, { once: true });
    queue.push(job);
    next();
  });
}

export async function recognise(
  image: ImageBitmap,
  menu: string[],
): Promise<Match> {
  if (state.status !== "ready" || !menu.length) return { dish: null, score: 0 };
  const result = await enqueue({ image, menu });
  if (!("score" in result)) throw Error("Expected a dish");
  return { dish: result.dish, score: result.score };
}
export async function predictPair(
  photos: [File, File],
  menu: string[],
  signal: AbortSignal,
) {
  const result = await enqueue({ photos, menu }, signal);
  if (!("share" in result)) throw Error("Expected a pair");
  return result;
}
