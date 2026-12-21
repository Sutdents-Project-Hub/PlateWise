import { afterEach, expect, it, vi } from "vitest";
import { loadSample } from "./PhotoAssist";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("cycles through low, middle and high measured portions and wraps", async () => {
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response("photo", { headers: { "Content-Type": "image/jpeg" } }),
  );
  let next = 0;
  for (const [id, fraction] of [
    [531, 2 / 35],
    [456, 0.5],
    [342, 20 / 21],
    [531, 2 / 35],
  ]) {
    const result = await loadSample(next, new AbortController().signal);
    if (result.error) throw Error();
    expect(result.photos.map((file) => file.name)).toEqual([
      `${id}-before.jpg`,
      `${id}-after.jpg`,
    ]);
    expect(result.measured).toBe(fraction);
    next = result.next;
  }
});

it("offers local photos when a fetch fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  const result = await loadSample(0, new AbortController().signal);
  expect(result.error?.((zh) => zh)).toContain("確認網路連線");
  expect(result.error?.((_, en) => en)).toContain(
    "choose photos on this device",
  );
});
