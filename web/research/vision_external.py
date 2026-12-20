"""Independent zero-shot audit on CC BY Open Images validation images."""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
from hashlib import sha256
import json
import subprocess
import numpy as np
from vision_embed import RAW, VISION, MODELS, fetch, session, unit, resize
from vision_dishes import NAMES, measure

INDEX = {
    "v7/oidv7-class-descriptions.csv": "84a4373a0efb7fd6d93fe19b0e7ceb6c1b855c233d13b9b78a9a33655c9fdce3",
    "v7/oidv7-val-annotations-human-imagelabels.csv": "92ddbdfceb3626e044df5e89100b24f6c22a79c1888a4bddd00a6f231d86d56a",
    "2018_04/validation/validation-images-with-rotation.csv": "ed93a0e121fe345effdfc7359b848dbc64a1ff6778c8c73563157cb500b33a17",
}
MATCHES = {
    "Rice": "Rice",
    "Chicken meat": "Chicken",
    "Fried egg": "Fried egg",
    "Fish (Food)": "Fish",
    "Meatball": "Meatballs",
    "Scrambled eggs": "Scrambled eggs",
    "Sausage": "Sausage",
    "Banana": "Banana",
    "Apple": "Apple",
    "Orange (fruit)": "Orange",
    "Milk": "Milk",
}
SOURCE = "https://storage.googleapis.com/openimages/"
PHOTOS = "https://open-images-dataset.s3.amazonaws.com/validation/"


def download(url):
    path = RAW / url.split("/")[-1]
    if not path.exists():
        subprocess.run(
            ["curl", "--proto", "=https", "-fLsS", "--retry", "2", url, "-o", str(path)],
            check=True,
        )
    return path


def sample():
    paths = []
    for part, digest in INDEX.items():
        path = download(SOURCE + part)
        assert sha256(path.read_bytes()).hexdigest() == digest
        paths.append(path)
    with paths[0].open() as f:
        labels = dict(csv.reader(f))
    with paths[2].open() as f:
        licensed = {
            r["ImageID"]
            for r in csv.DictReader(f)
            if r["License"] == "https://creativecommons.org/licenses/by/2.0/"
        }
    positives = defaultdict(set)
    with paths[1].open() as f:
        for r in csv.DictReader(f):
            name = labels[r["LabelName"]]
            if name in MATCHES and float(r["Confidence"]) == 1 and r["ImageID"] in licensed:
                positives[r["ImageID"]].add(MATCHES[name])
    rows = []
    for label in MATCHES.values():
        ids = sorted(i for i, names in positives.items() if names == {label})[:10]
        print(label, len(ids), flush=True)
        rows.extend((i, label) for i in ids)
    return rows


def get_image(row):
    return download(PHOTOS + row[0] + ".jpg")


if __name__ == "__main__":
    rows = sample()
    with ThreadPoolExecutor(3) as pool:
        paths = list(pool.map(get_image, rows))
    digest = sha256(b"".join(sha256(p.read_bytes()).digest() for p in paths)).hexdigest()
    print("Image set", digest, flush=True)

    assert digest == "bc02b4d5ce79a6f9033a8342b19012abad68d4a975972a53d2dff8fda4ba9dc1"
    path, expected, mean, std = MODELS["clip"]
    model = session(fetch(path, expected))
    embeddings = []
    for path in paths:
        x = (resize(path.read_bytes()) - mean) / std
        values = x.transpose(2, 0, 1)[None].astype("f")
        embeddings.append(unit(model.run(None, {"pixel_values": values})[0][0]))
    vectors = np.asarray(json.loads((VISION / "dishes.json").read_text())["vectors"])
    labels = {n[1]: i for i, n in enumerate(NAMES) if n[1] in MATCHES.values()}
    result = measure(rows, np.array(embeddings) @ vectors.T, labels)
    print(result)
    (VISION / "external.json").write_text(json.dumps(result, indent=2) + "\n")
