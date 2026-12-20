// Run from web/research. Consume only local outputs of browser_inputs.py.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createRequire } from "node:module";
import { build } from "vite";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const vision = process.argv.includes("--vision");
const result = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    lib: {
      entry: vision ? "../src/vision/worker.ts" : "../src/research/predict.ts",
      formats: vision ? ["es"] : ["iife"],
      name: "Photo",
    },
  },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const code = result[0].output[0].code;
  let covered = 0;
  const byFold = [];
  if (vision) {
    // Feed only pinned resources already present on disk. No outgoing requests.
    const ort = createRequire(
      require.resolve("@huggingface/transformers"),
    ).resolve("onnxruntime-web");
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === "localhost")
        return route.fulfill({
          contentType: "text/html",
          body: "<body></body>",
        });
      const file = url.pathname.split("/").pop();
      const path = ["config.json", "vision_model_q4.onnx"].includes(file)
        ? ".raw/" + file
        : /^ort-wasm-simd-threaded\.asyncify\.(mjs|wasm)$/.test(file)
          ? ort.slice(0, ort.lastIndexOf("/") + 1) + file
          : null;
      if (!path) return route.abort();
      return route.fulfill({
        path,
        headers: { "access-control-allow-origin": "*" },
      });
    });
    await page.goto("http://localhost:4311/");
    await page.evaluate(async (source) => {
      const worker = new Worker(
        URL.createObjectURL(new Blob([source], { type: "text/javascript" })),
        { type: "module" },
      );
      window.send = (data) =>
        new Promise((resolve, reject) => {
          worker.onerror = (e) => reject(Error(e.message));
          worker.onmessage = ({ data }) => {
            if (data.error) reject(Error(data.error));
            else if (data.progress === undefined) resolve(data);
          };
          worker.postMessage(data);
        });
      const { ready } = await window.send({ load: true, wasmOnly: true });
      if (ready !== "wasm") throw Error("Expected WASM");
    }, code);
  } else await page.addScriptTag({ content: code });
  const errors = [],
    masses = [],
    deltas = [];
  let folds = 0;
  for await (const line of createInterface({ input: process.stdin })) {
    const item = JSON.parse(line);
    if (item.trees || item.head) {
      byFold.push([]);
      await page.evaluate((nodes) => {
        window.fold = nodes;
      }, item.trees ?? item.head);
      folds++;
      continue;
    }
    let prediction;
    if (vision) {
      const r = await page.evaluate(async (encoded) => {
        const photos = encoded.map(
          (s) =>
            new File(
              [Uint8Array.from(atob(s), (c) => c.charCodeAt(0))],
              "plate",
            ),
        );
        return (await window.send({ photos, menu: [], head: window.fold }))
          .result;
      }, item.photos);
      prediction = r.share;
      covered += Number(r.low <= item.actual && item.actual <= r.high);
      byFold.at(-1).push(Math.abs(prediction - item.actual) * 100);
      if (errors.length % 50 === 0) console.error("Checked", errors.length);
    } else
      prediction = await page.evaluate(async (photos) => {
        const [a, b] = await Promise.all(
          photos.map((encoded) => {
            const data = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
            const type =
              data[0] === 137
                ? "image/png"
                : data[0] === 255
                  ? "image/jpeg"
                  : "image/webp";
            return Photo.pixels(new File([data], "dish", { type }));
          }),
        );
        const x = Photo.features(a, b);
        if (x[44] === 0) throw Error("Indistinguishable images");
        return Photo.predictShare(x, window.fold);
      }, item.photos);
    assert(prediction >= 0 && prediction <= 1);
    errors.push(Math.abs(prediction - item.actual) * 100);
    masses.push(Math.abs(prediction - item.actual) * item.grams);
    deltas.push(Math.abs(prediction - item.python) * 100);
  }
  assert.equal(folds, 5);
  assert.equal(errors.length, 514);
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const metrics = {
    chromium: browser.version(),
    pairs: errors.length,
    shareMAE: mean(errors),
    gramsMAE: mean(masses),
    meanGapToPython: mean(deltas),
    errorsOver30pp: errors.filter((x) => x > 30).length,
  };
  if (vision) {
    Object.assign(metrics, {
      covered,
      folds: byFold.map(mean),
      maxGapToPython: Math.max(...deltas),
    });
    assert(
      metrics.meanGapToPython < 1,
      "Mean prediction difference exceeded one point",
    );
  }
  console.log(metrics);
  writeFileSync(
    vision ? "../src/vision/browser.json" : "../src/research/browser.json",
    JSON.stringify(metrics, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
