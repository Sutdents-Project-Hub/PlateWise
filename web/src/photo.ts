import { key, sum, type Space } from "./core";
// Store normalized 4 × 4 × 4 RGB histogram bins from a central crop.
export async function fingerprint(file: File) {
  if (
    file.size > 12000000 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error();
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const w = Math.min(image.width, image.height) * 0.75;
    ctx.drawImage(
      image,
      (image.width - w) / 2,
      (image.height - w) / 2,
      w,
      w,
      0,
      0,
      64,
      64,
    );
    const pixels = ctx.getImageData(0, 0, 64, 64).data,
      bins = Array<number>(64).fill(0);
    for (let i = 0; i < pixels.length; i += 4)
      bins[
        (pixels[i] >> 6) * 16 + (pixels[i + 1] >> 6) * 4 + (pixels[i + 2] >> 6)
      ] += 1 / 4096;
    return bins;
  } finally {
    image.close();
  }
}
export function classify(
  samples: Space["samples"],
  features: number[],
  menu: string[],
) {
  const scores = menu
    .filter(Boolean)
    .map((name) => {
      const examples = samples.filter((s) => key(s.name) === key(name));
      const score = Math.max(
        0,
        ...examples.map((s) =>
          sum(features.map((p, i) => Math.min(p, s.features[i]))),
        ),
      );
      return { name, score };
    })
    .sort((a, b) => b.score - a.score);
  return {
    scores,
    clear:
      scores.filter((s) => samples.some((t) => key(s.name) === key(t.name)))
        .length >= 2 &&
      scores[0].score >= 0.65 &&
      scores[0].score - scores[1].score >= 0.12,
  };
}
