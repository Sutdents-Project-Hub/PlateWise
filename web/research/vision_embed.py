"""Frozen, single-image ONNX features. Run here after ingest.py."""

from hashlib import sha256
from io import BytesIO
import json
import subprocess
from zipfile import ZipFile

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps
from ingest import RAW, ROOT, verify, images

CLIP = "Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/"
DINO = "Xenova/dinov2-small/resolve/c2bb04a51fab207c420665f1946016107bffc701/"
VISION = ROOT.parent / "src" / "vision"
MODELS = {
    "clip": (
        CLIP + "onnx/vision_model_q4.onnx",
        "0769eb1d2f6f68927bbfa6e5330df4c4c3c112f89cd43eae28baafa9e6bd34b4",
        [0.48145466, 0.4578275, 0.40821073],
        [0.26862954, 0.26130258, 0.27577711],
    ),
    "dino": (
        DINO + "onnx/model_quantized.onnx",
        "3afdc8bc63b50558d6e5770f5b799bb82455c2311183a2de43803f343a29d917",
        [0.485, 0.456, 0.406],
        [0.229, 0.224, 0.225],
    ),
}


def fetch(path, digest):
    file = RAW / path.split("/")[-1]
    if not file.exists():
        subprocess.run(
            [
                "curl",
                "-fLsS",
                "--retry",
                "2",
                "--proto",
                "=https",
                "https://huggingface.co/" + path,
                "-o",
                str(file),
            ],
            check=True,
        )
    if sha256(file.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Check provenance of {file.name} before continuing")
    return str(file)


def session(path):
    ort.disable_telemetry_events()
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    return ort.InferenceSession(path, options, providers=["CPUExecutionProvider"])


def unit(x):
    return x / np.linalg.norm(x, axis=-1, keepdims=True)


def resize(data):
    with Image.open(BytesIO(data)) as im:
        x = np.asarray(ImageOps.exif_transpose(im).convert("RGB"), dtype=float)
    for axis in (0, 1):
        edges = np.arange(225) * len(x) // 224
        counts = np.diff(edges).clip(min=1)
        # Average integer bins, repeating pixels for empty bins.
        x = (
            np.diff(np.concatenate([np.zeros_like(x[:1]), x.cumsum(0)])[edges], axis=0)
            / counts[:, None, None]
            if len(x) >= 224
            else x[edges[:-1]]
        )
        x = x.swapaxes(0, 1)
    return x / 255


if __name__ == "__main__":
    verify()
    fetch(
        CLIP + "config.json", "493ef57ff783e42d1530c91b53469b7fdf8db8a9c1408e86998fcb7899a4f495"
    )
    with ZipFile(RAW / "id.zip") as z:
        rows = images(z)["rows"]
        assert rows == json.loads((RAW / "normalized.json").read_text())["id"]["rows"]
        for name, (path, digest, mean, std) in MODELS.items():
            model = session(fetch(path, digest))
            pairs = []
            for i, row in enumerate(rows):
                if i % 100 == 0:
                    print(name, i, flush=True)
                pair = []
                for k in (2, 4):
                    x = (resize(z.read(row[k])) - mean) / std
                    result = model.run(
                        None, {"pixel_values": x.transpose(2, 0, 1)[None].astype("f")}
                    )[0][0]
                    pair.append(unit(result if name == "clip" else result[0]))
                pairs.append(pair)
            np.save(RAW / f"{name}.npy", pairs)
