"""Nested grouped assessment. Write only aggregates and the all-data ridge head."""

from itertools import product
import json
import numpy as np
from sklearn.model_selection import GroupKFold
from sklearn.linear_model import Ridge
from vision_embed import RAW, VISION
from train import forest, visual, pixels
from zipfile import ZipFile


def design(pairs):
    a, b = pairs.astype(float).transpose(1, 0, 2)
    cosine = (a * b).sum(1)
    return np.c_[b - a, b, cosine, cosine**2]


def fit(x, y, groups):
    # Compare change only, absolute appearance only, and combinations.
    # Extra weight on cosine tests whether visual similarity helps across dishes.
    options = []
    for (delta, after, sim), alpha in product(
        [(1, 0, 0), (0, 1, 1), (1, 1, 1), (1, 0.3, 3)], [0.01, 0.1, 1.0, 10.0]
    ):
        d = (x.shape[1] - 2) // 2
        scale = np.repeat([delta, after, sim], [d, d, 2])
        z = x * scale
        inner = np.empty_like(y)
        for tr, te in GroupKFold(4).split(x, y, groups):
            assert set(groups[tr]).isdisjoint(groups[te])
            inner[te] = Ridge(alpha).fit(z[tr], y[tr]).predict(z[te])
        for slope in [1.0, 1.25, 1.5]:
            error = abs(y - np.clip(0.5 + slope * (inner - 0.5), 0, 1))
            options.append((error.mean(), scale, alpha, slope, error))
    _, scale, alpha, slope, error = min(options, key=lambda r: r[0])
    reg = Ridge(alpha).fit(x * scale, y)
    return dict(
        weights=(reg.coef_ * scale * slope).round(10).tolist(),
        bias=float(0.5 + slope * (reg.intercept_ - 0.5)),
        radius=float(np.quantile(error, 0.8, method="higher")),
        alpha=alpha,
        slope=slope,
    )


def metrics(y, pred, radius, tests):
    err = abs(pred - y)
    return dict(
        n=len(y),
        mae=float(err.mean() * 100),
        misses=int(sum(err > 0.30)),
        folds=[float(err[t].mean() * 100) for t in tests],
        covered=int(sum(err <= radius)),
        meanWidth=float(
            100 * np.mean(np.minimum(1, pred + radius) - np.maximum(0, pred - radius))
        ),
    )


def run(rows):
    y = np.array([r[5] / r[3] for r in rows])
    groups = np.array([r[1] for r in rows])
    assert len(y) == 514 and len(set(groups)) == 34
    with ZipFile(RAW / "id.zip") as z:
        old = np.array([visual(pixels(z, r[2]), pixels(z, r[4])) for r in rows])
    folds = list(GroupKFold(5).split(old, y, groups))
    tests = [te for _, te in folds]
    assert sorted(np.concatenate(tests)) == list(range(514))
    report = {}
    for name in ("trees", "clip", "dino"):
        x = old if name == "trees" else design(np.load(RAW / f"{name}.npy"))
        pred = np.empty_like(y)
        radius = np.zeros_like(y)
        held = []
        for tr, te in folds:
            assert set(groups[tr]).isdisjoint(groups[te])
            if name == "trees":
                pred[te] = forest(x[tr], y[tr]).predict(x[te])
                continue
            head = fit(x[tr], y[tr], groups[tr])
            pred[te] = np.clip(x[te] @ head["weights"] + head["bias"], 0, 1)
            radius[te] = head["radius"]
            held.append(dict(head=head, indices=te.tolist(), python=pred[te].tolist()))
        result = metrics(y, pred, radius, tests)
        if name == "trees":
            del result["covered"], result["meanWidth"]
        if name == "clip":
            (RAW / "held.json").write_text(json.dumps(held))
            full = fit(x, y, groups)
            (VISION / "head.json").write_text(json.dumps(full, separators=(",", ":")) + "\n")
        print(name, result, flush=True)
        report[name] = result
    (VISION / "scores.json").write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    run(json.loads((RAW / "normalized.json").read_text())["id"]["rows"])
