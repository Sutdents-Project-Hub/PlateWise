"""Chronological attendance simulation. Export aggregate scores only."""
from collections import defaultdict
from datetime import date
import json
from math import ceil
from pathlib import Path
import sys

import numpy as np
from sklearn.linear_model import Ridge

ROOT = Path(__file__).resolve().parent
RATIOS = (1, 2, 4, 9, 19)


def observations(sites):
    # Match train.py's lag features. Every window ends before service.
    for site, records in sites.items():
        past = []
        for day, count in sorted(records):
            d = date.fromisoformat(day)
            if past:
                assert past[-1][0] < d
            if len(past) >= 20:
                window = past[-20:]
                counts = np.array([v for _, v in window])
                same = [v for t, v in window if t.weekday() == d.weekday()]
                mean = counts.mean()
                features = [
                    counts[-1]/mean, counts[-5:].mean()/mean, counts.std()/mean,
                    min((d-window[-1][0]).days, 30)/30,
                    *[int(i == d.weekday()) for i in range(7)],
                    *[int(i == d.month) for i in range(1, 13)]]
                yield (site, day, count, counts.sum(), np.mean(same) if same else mean,
                       features)
            past.append((d, count))


def lag_ridge(features, counts, base, days):
    # Earlier years supply genuine out-of-sample calibration errors.
    # Freeze the final fit through 2018 for both test years.
    years = np.minimum(np.array([int(day[:4]) for day in days]), 2019)
    out = np.full(len(days), np.nan)
    for year in np.unique(years)[1:]:
        train, predict = years < year, years == year
        model = Ridge(alpha=20).fit(features[train], counts[train]/base[train])
        out[predict] = np.maximum(0, model.predict(features[predict])*base[predict])
    return out


def fixed(total, actual, train):
    # Integer arithmetic implements ceil((sum/20) * (1+m)) without float drift.
    def prep(values, step):
        return (values * (1000+step) + 19999) // 20000

    x, y = total[train], actual[train]
    losses = []
    for step in range(1001):
        delta = prep(x, step) - y
        over, under = np.maximum(delta, 0).sum(), np.maximum(-delta, 0).sum()
        losses.append([over + ratio*under for ratio in RATIOS])
    return np.column_stack([prep(total, step) for step in np.argmin(losses, axis=0)])


def calibrate(sites, point, actual):
    errors = defaultdict(list)
    batches = np.full((len(point), len(RATIOS)), np.nan)
    coverage = np.full(len(point), np.nan)
    for i, (site, p, y) in enumerate(zip(sites, point, actual)):
        if not np.isfinite(p):
            continue
        past = sorted(errors[site][-60:])
        n = len(past)
        if n >= 5:
            radius = sorted(map(abs, past))[ceil(.8*(n+1))-1]
            coverage[i] = 100 * int(abs(y-p) <= radius)
            for j, r in enumerate(RATIOS):
                batches[i, j] = ceil(p + max(0, past[ceil(n*r/(1+r))-1]))
        errors[site].append(y-p)
    return batches, coverage


def matched(rolling, fixed_curve):
    # Each row is [surplus, shortfall]. Resolve equal shortfalls before interpolation.
    over, under = rolling
    points = {}
    for w, s in fixed_curve:
        points[s] = min(w, points.get(s, w))
    x = sorted(points)
    if not x[0] <= under <= x[-1]:
        return None
    return float(over - np.interp(under, x, [points[s] for s in x]))


def comparison(site, curves):
    groups = np.unique(site)
    totals = np.array([curves[site == g].sum(axis=0) for g in groups])
    sizes = np.array([(site == g).sum() for g in groups])
    avg = curves.mean(axis=0)
    result = dict(sites=len(groups), ratios=RATIOS,
                  frontier={name: a.round(5).tolist() for name, a in
                            zip(("fixed", "rolling", "ridge"), avg)})
    primary = RATIOS.index(4)
    draws = np.random.default_rng(20261220).integers(len(groups), size=(2000, len(groups)))
    for i, ref, name in ((1, 0, "rolling"), (2, 0, "ridge"), (2, 1, "ridgeVsRolling")):
        if i >= len(avg):
            break
        delta = matched(avg[i, primary], avg[ref])
        item = dict(delta=round(delta, 5) if delta is not None else None)
        if len(groups) > 1:
            samples = []
            for draw in draws:
                sample = totals[draw].sum(axis=0) / sizes[draw].sum()
                value = matched(sample[i, primary], sample[ref])
                if value is not None:
                    samples.append(value)
            item.update(supported=len(samples),
                        ci=np.percentile(samples, [2.5, 97.5]).round(4).tolist()
                        if samples else None)
        result[name] = item
    return result


def evaluate(sites, start, ridge=False):
    site, days, actual, total, weekday, x = map(np.array, zip(*observations(sites)))
    base = total / 20
    points = dict(mean=base, weekday=weekday)
    if ridge:
        points["ridge"] = lag_ridge(x, actual, base, days)
    predictions = {k: calibrate(site, p, actual) for k, p in points.items()}
    eligible = np.logical_and.reduce([np.isfinite(c) for _, c in predictions.values()])
    test = (days >= start) & eligible
    fixed_prep = fixed(total, actual, days < start)
    scores = {}

    def score(label, name, prep):
        delta = prep[test] - actual[test]
        over, under = np.maximum(delta, 0).mean(), np.maximum(-delta, 0).mean()
        values = [np.abs(points[name][test]-actual[test]).mean(),
                  (over+4*under)/5, predictions[name][1][test].mean(), over, under]
        scores[label] = dict(zip(("mae", "pinball", "coverage", "waste", "short"),
                                 [round(float(v), 3) for v in values]))

    score("fixed", "mean", fixed_prep[:, RATIOS.index(4)])
    policies = [fixed_prep]
    for name, (prep, _) in predictions.items():
        score(name, name, np.ceil(points[name]))
        score(name+"Buffered", name, prep[:, RATIOS.index(4)])
        if name != "weekday":
            policies.append(prep)
    delta = np.stack(policies, axis=1)[test] - actual[test, None, None]
    curves = np.stack([np.maximum(delta, 0), np.maximum(-delta, 0)], axis=-1)
    return dict(n=int(test.sum()), start=str(min(days[test])), end=str(max(days[test])),
                scores=scores, **comparison(site[test], curves))


if __name__ == "__main__":
    raw = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".raw"
    data = json.loads((raw / "normalized.json").read_text())
    fi = {0: [(day, diners) for day, _, diners, *_ in data["fi"]["rows"]]}
    se = defaultdict(list)
    for site, day, count in data["se"]["rows"]:
        se[site].append((day, count))
    report = dict(finland=evaluate(fi, "2025-03-17"),
                  sweden=evaluate(se, "2019-01-01", ridge=True))
    (ROOT.parent / "src/supply/evidence.json").write_text(
        json.dumps(report, indent=2) + "\n")
