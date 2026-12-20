export const revision = "6b7c523703ae26e39be4b03774966f8571c7f523";
export const modelId = "Xenova/clip-vit-base-patch32";
const hub = `https://huggingface.co/${modelId}/resolve/${revision}/`;
const ort =
  "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort-wasm-simd-threaded.asyncify";
export const assets = [
  {
    url: ort + ".mjs",
    size: 53057,
    hash: "0966b6105cd936744498aa60df7a22cbd47af3374dbc64a9ab561c08a71e3611",
  },
  {
    url: ort + ".wasm",
    size: 26861777,
    hash: "49871f5a4409519797e127440868a6d1923339d9185907f301a5b2a1d90af082",
  },
  {
    url: hub + "config.json",
    size: 4524,
    hash: "493ef57ff783e42d1530c91b53469b7fdf8db8a9c1408e86998fcb7899a4f495",
  },
  {
    url: hub + "onnx/vision_model_q4.onnx",
    size: 63642858,
    hash: "0769eb1d2f6f68927bbfa6e5330df4c4c3c112f89cd43eae28baafa9e6bd34b4",
  },
];
export const bytes = assets.reduce((s, a) => s + a.size, 0);
export const cacheName = "platewise-vision-v1";
export async function available() {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  return assets.every((a) => keys.some((k) => k.url === a.url));
}
