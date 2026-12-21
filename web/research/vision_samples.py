"""Build upload fixtures from verified LeFood-Set and Open Images data."""

import argparse
from collections import Counter
import csv
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageOps
from ingest import MANIFEST, RAW, ROOT, images
import vision_external as external

PACK = ROOT.parents[1] / "samples/photos"
PUBLIC = ROOT.parent / "public/samples"
ENGLISH = dict(line.split("|") for line in """ayam bumbu bistik|Chicken in steak sauce
ayam bumbu laos|Galangal chicken
ayam bumbu srundeng|Chicken with toasted coconut
ayam suwir|Shredded chicken
bali putih telur|Balinese-style egg whites
bali tahu|Balinese-style tofu
bali telur|Balinese-style eggs
bola bola daging|Meatballs
bubur|Porridge
dadar jagung goreng|Fried corn fritter
dadar jagung kukus|Steamed corn cake
ikan acar kuning|Fish with turmeric pickles
ikan bb asam manis|Sweet and sour fish
kroket daging|Meat croquette
nasi|Rice
opor ayam|Chicken in coconut milk
opor telur|Eggs in coconut milk
orek tempe|Stir-fried tempeh
oseng bakso|Stir-fried meatballs
oseng sosis|Stir-fried sausage
oseng tahu|Stir-fried tofu
perkedel kentang|Potato patty
rendang ayam|Chicken rendang
sambel goreng rempela ati|Gizzards and liver in chili sauce
tahu bulat|Tofu balls
tahu bumbu kecap|Tofu in soy sauce
tahu goreng|Fried tofu
telur mata sapi|Fried egg
telur orak arik|Scrambled eggs
tempe bb kuning|Turmeric tempeh
tempe bumbu bacem|Sweet braised tempeh
tempe goreng|Fried tempeh
tim|Soft steamed rice
tumis bakso|Sautéed meatballs""".splitlines())


def jpeg(data, name):
    with Image.open(BytesIO(data)) as source:
        image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((800, 800), Image.Resampling.LANCZOS)
        image.info.clear()
        image.save(PACK / name, quality=85, optimize=True)


def pairs(raw):
    archive = raw / "id.zip"
    assert sha256(archive.read_bytes()).hexdigest() == MANIFEST["id.zip"]["sha256"]
    held = raw / "held.json"
    predictions = {}
    if held.exists():
        for fold in json.loads(held.read_text()):
            predictions.update(zip(fold["indices"], fold["python"], strict=True))
        assert sorted(predictions) == list(range(514))
    with ZipFile(archive) as z, (PACK / "pairs.csv").open("w", newline="") as f:
        rows = images(z)["rows"]
        assert len(rows) == 514
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["id", "dish", "english", "before", "after", "start_g",
                         "left_g", "measured_fraction", "clip_outer_fraction"])
        used = Counter()
        for target, count in [(0.05, 8), (0.5, 14), (0.95, 8)]:
            pool = {i for i, r in enumerate(rows)
                    if (0.05 if r[5]*10 <= r[3] else 0.95 if r[5]*10 >= 9*r[3] else 0.5) == target}
            for j in range(count):
                def rank(i):
                    uid, dish, _, start, _, left = rows[i]
                    return used[dish], abs(left/start - target), uid

                i = min(pool, key=rank)
                pool.remove(i)
                uid, dish, pre, start, post, left = rows[i]
                used[dish] += 1
                files = [f"pairs/{uid:03}-{side}.jpg" for side in ("before", "after")]
                for path, name in zip((pre, post), files):
                    jpeg(z.read(path), name)
                    if j == 0:
                        (PUBLIC / Path(name).name).write_bytes((PACK / name).read_bytes())
                writer.writerow([uid, dish, ENGLISH[dish], *files, start, left,
                                 left/start, predictions.get(i, "")])


def dishes():
    rows = external.sample()
    with (external.RAW / "validation-images-with-rotation.csv").open() as f:
        credits = {r["ImageID"]: r for r in csv.DictReader(f)}
    counts = Counter()
    with (PACK / "dishes.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["file", "category", "author", "original_page", "license", "title"])
        for uid, label in rows:
            # Exclude aquarium, market and shellfish scenes from the fish candidates.
            if label == "Fish" and uid not in {"02ec05fac2e747a6", "037d936048132a4c", "055c2ef4279144c4"}:
                continue
            if counts[label] >= (3 if label in {"Rice", "Chicken", "Fish"} else 2):
                continue
            credit = credits[uid]
            assert credit["License"] == "https://creativecommons.org/licenses/by/2.0/"
            name = f"dishes/{uid}.jpg"
            jpeg(external.get_image((uid, label)).read_bytes(), name)
            writer.writerow([name, label, credit["Author"], credit["OriginalLandingURL"],
                             credit["License"], credit["Title"]])
            counts[label] += 1
    assert sum(counts.values()) == 25


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", type=Path, default=RAW, help="Read id.zip and optional held.json here")
    args = parser.parse_args()
    for folder in (PACK / "pairs", PACK / "dishes", PUBLIC, external.RAW):
        folder.mkdir(parents=True, exist_ok=True)
    pairs(args.raw)
    dishes()
