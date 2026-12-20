import {
  CLIPVisionModelWithProjection,
  Tensor,
  env,
} from "@huggingface/transformers";
import { assets, bytes, cacheName, modelId, revision } from "./assets";
import {
  normalize,
  preprocess,
  estimate,
  recognize,
  type Head,
} from "./predict";

type Command =
  | { load: true; wasmOnly?: boolean; cacheOnly?: boolean }
  | { image: ImageBitmap; menu: string[] }
  | { photos: [File, File]; menu: string[]; head?: Head };
type Device = "webgpu" | "wasm";
type Model = Awaited<ReturnType<typeof create>>;
const create = (device: Device) =>
  CLIPVisionModelWithProjection.from_pretrained(modelId, {
    device,
    dtype: "q4",
    revision,
  });
let model: Model, device: Device;
let retryOnCpu = false;
async function load(wasmOnly = false, cacheOnly = false) {
  const cache = await caches.open(cacheName);
  let loaded = 0,
    percent = -1;
  const read = async ({ url, size, hash }: (typeof assets)[number]) => {
    const cached = await cache.match(url);
    if (cacheOnly && !cached) throw Error("Cache miss");
    const response =
      cached ??
      (await fetch(url, {
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }));
    if (!response.ok || !response.body) throw Error("Unavailable file");
    const reader = response.body.getReader(),
      buffer = new Uint8Array(size);
    let i = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer.set(value, i);
      i += value.length;
      loaded += value.length;
      const progress = Math.floor((loaded * 100) / bytes);
      if (progress !== percent)
        self.postMessage({ progress: (percent = progress) });
    }
    const digest = new Uint8Array(
      await crypto.subtle.digest("SHA-256", buffer),
    );
    if (
      i !== size ||
      Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("") !==
        hash
    ) {
      await cache.delete(url);
      throw Error("File integrity error");
    }
    if (!cached) await cache.put(url, new Response(buffer));
    return buffer;
  };
  const wasm = env.backends.onnx.wasm!;
  env.allowLocalModels = false;
  env.useBrowserCache = env.useWasmCache = false;
  wasm.numThreads = 1;
  const factory = URL.createObjectURL(
    new Blob([await read(assets[0])], { type: "text/javascript" }),
  );
  wasm.wasmPaths = { mjs: factory };
  wasm.wasmBinary = await read(assets[1]);
  env.fetch = async (input) => {
    const asset = assets.slice(2).find((a) => a.url === String(input));
    if (!asset) throw Error("Unexpected model file");
    return new Response(await read(asset));
  };
  const gpu = (
    navigator as Navigator & {
      gpu?: { requestAdapter(): Promise<unknown> };
    }
  ).gpu;
  const adapter = !wasmOnly && (await gpu?.requestAdapter().catch(() => null));
  device = adapter ? "webgpu" : "wasm";
  retryOnCpu = !!adapter;
  model = await create(device);
  return device;
}

async function encode(source: File | ImageBitmap) {
  const bitmap =
    source instanceof File ? await createImageBitmap(source) : source;
  try {
    const { width, height } = bitmap;
    if (width * height > 32000000) throw Error("Photo too large");
    const ctx = new OffscreenCanvas(width, height).getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    const input = preprocess(ctx.getImageData(0, 0, width, height));
    const { image_embeds } = await model({
      pixel_values: new Tensor("float32", input, [1, 3, 224, 224]),
    });
    return normalize(Array.from(image_embeds.data as Float32Array));
  } finally {
    bitmap.close();
  }
}

self.onmessage = async ({ data }: MessageEvent<Command>) => {
  try {
    if ("load" in data) {
      self.postMessage({ ready: await load(data.wasmOnly, data.cacheOnly) });
      return;
    }
    if ("image" in data) {
      const { dish, score } = recognize(await encode(data.image), data.menu);
      self.postMessage({ result: { dish, score }, device });
      return;
    }
    const pair = async () => {
      const a = await encode(data.photos[0]),
        b = await encode(data.photos[1]);
      return { ...estimate(a, b, data.head), ...recognize(a, data.menu) };
    };
    self.postMessage({ result: await pair(), device });
  } catch (error) {
    // Transformers.js 4.3.2 chains Web sessions onto the last promise.
    // A rejection requires a fresh worker, including for inference failures.
    self.postMessage({ error: String(error), retryOnCpu });
  }
};
