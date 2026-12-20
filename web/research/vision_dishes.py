"""Generate fixed text embeddings, then score untouched before-photo labels."""

import json
import numpy as np
from tokenizers import Tokenizer
from vision_embed import RAW, VISION, CLIP, fetch, session, unit

# Traditional and English names, followed by synonyms for menu matching.
NAMES = [
    ["白飯", "Rice", "白米飯", "米飯"],
    ["雞肉", "Chicken"],
    ["豆腐", "Tofu"],
    ["荷包蛋", "Fried egg"],
    ["魚", "Fish"],
    ["肉丸", "Meatballs", "貢丸"],
    ["炒蛋", "Scrambled eggs"],
    ["香腸", "Sausage"],
    ["粥", "Rice porridge"],
    ["滷蛋", "Braised egg"],
    ["糙米飯", "Brown rice"],
    ["五穀飯", "Multigrain rice"],
    ["炒高麗菜", "Stir-fried cabbage", "高麗菜"],
    ["照燒雞腿", "Teriyaki chicken"],
    ["番茄炒蛋", "Tomato & egg", "蕃茄炒蛋"],
    ["雞肉飯", "Chicken rice"],
    ["牛肉麵", "Beef noodles"],
    ["麻婆豆腐", "Mapo tofu"],
    ["青江菜", "Bok choy", "炒青江菜"],
    ["玉米濃湯", "Corn soup"],
    ["洋蔥炒蛋", "Eggs with onion"],
    ["香蕉", "Banana"],
    ["蘋果", "Apple"],
    ["橘子", "Orange"],
    ["芭樂", "Guava"],
    ["鮮奶", "Milk", "鮮乳"],
    ["三杯雞", "Three cup chicken"],
    ["咖哩雞", "Chicken curry"],
    ["炒菠菜", "Spinach", "菠菜"],
    ["地瓜飯", "Sweet potato rice"],
    ["味噌湯", "Miso soup"],
    ["小番茄", "Cherry tomatoes"],
]
# Broad matches only. Do not equate tempeh with tofu or spiced eggs with braised eggs.
LABELS = {
    "Rice": ["nasi", "tim"],
    "Chicken": [
        "ayam bumbu bistik",
        "rendang ayam",
        "ayam bumbu laos",
        "ayam bumbu srundeng",
        "ayam suwir",
        "opor ayam",
    ],
    "Tofu": ["bali tahu", "tahu bumbu kecap", "tahu bulat", "oseng tahu", "tahu goreng"],
    "Fish": ["ikan acar kuning", "ikan bb asam manis"],
    "Fried egg": ["telur mata sapi"],
    "Meatballs": ["tumis bakso", "bola bola daging", "oseng bakso"],
    "Scrambled eggs": ["telur orak arik"],
    "Sausage": ["oseng sosis"],
    "Rice porridge": ["bubur"],
}
MIN_SCORE, GAP = 0.20, 0.015


def encode():
    tokenizer = Tokenizer.from_file(
        fetch(
            CLIP + "tokenizer.json",
            "f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd",
        )
    ).compile()
    model = session(
        fetch(
            CLIP + "onnx/text_model_quantized.onnx",
            "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a",
        )
    )

    def text(s):
        ids = tokenizer.encode(s.lower()).ids
        return unit(model.run(None, {"input_ids": np.array([ids], dtype=np.int64)})[0][0])

    return (
        np.array(
            [
                unit(text(f"a photo of {dish}.") + text(f"a serving of {dish} on a plate."))
                for _, dish, *_ in NAMES
            ]
        )
        .astype(float)
        .round(7)
    )


def evaluate(vectors, rows):
    labels = {
        name: next(i for i, n in enumerate(NAMES) if n[1] == label)
        for label, names in LABELS.items()
        for name in names
    }
    scores = np.load(RAW / "clip.npy")[:, 0] @ vectors.T
    return measure(rows, scores, labels)


def measure(rows, scores, labels):
    rng = np.random.default_rng(42)
    report = {}
    for setting in ("menu", "open"):
        top1 = top3 = accepted = correct = unknown = false_accept = 0
        for row, score in zip(rows, scores, strict=True):
            truth = labels.get(row[1])
            menu = list(range(len(NAMES)))
            if setting == "menu":
                pool = sorted(set(labels.values()) - {truth})
                menu = rng.choice(pool, 5 if truth is None else 4, replace=False).tolist()
                if truth is not None:
                    menu.append(truth)
            order = sorted(menu, key=lambda k: -score[k])
            sure = score[order[0]] >= MIN_SCORE and score[order[0]] - score[order[1]] >= GAP
            if truth is None:
                unknown += 1
                false_accept += int(sure)
                continue
            top1 += int(truth == order[0])
            top3 += int(truth in order[:3])
            accepted += int(sure)
            correct += int(sure and truth == order[0])
        report[setting] = dict(
            classes=len(menu),
            n=len(rows) - unknown,
            top1=top1,
            top3=top3,
            accepted=accepted,
            correct=correct,
            unmapped=unknown,
            unmappedAccepted=false_accept,
        )
    return report


if __name__ == "__main__":
    vectors = encode()
    (VISION / "dishes.json").write_text(
        json.dumps(
            dict(names=NAMES, vectors=vectors.tolist(), minScore=MIN_SCORE, gap=GAP),
            ensure_ascii=False,
            separators=(",", ":"),
        )
        + "\n"
    )
    result = evaluate(vectors, json.loads((RAW / "normalized.json").read_text())["id"]["rows"])
    print(result)
    (VISION / "recognition.json").write_text(json.dumps(result, indent=2) + "\n")
