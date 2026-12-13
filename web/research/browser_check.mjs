// Run from web/research. Consume only local outputs of browser_inputs.py.
import { writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createRequire } from "node:module";
import { build } from "vite";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const result = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    lib: {
      entry: "../src/research/predict.ts",
      formats: ["iife"],
      name: "Photo",
    },
  },
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: result[0].output[0].code });
  const errors = [],
    masses = [],
    deltas = [];
  let folds = 0;
  for await (const line of createInterface({ input: process.stdin })) {
    const item = JSON.parse(line);
    if (item.trees) {
      await page.evaluate((nodes) => {
        window.fold = nodes;
      }, item.trees);
      folds++;
      continue;
    }
    const prediction = await page.evaluate(async (photos) => {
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
  console.log(metrics);
  writeFileSync(
    "../src/research/browser.json",
    JSON.stringify(metrics, null, 2) + "\n",
  );
} finally {
  await browser.close();
}
