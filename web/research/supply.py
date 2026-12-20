"""Chronological attendance simulation. Export aggregate scores only."""
from collections import defaultdict
from datetime import date
import json
from math import ceil
from pathlib import Path
import sys

import numpy as np
from sklearn.linear_model import Ridge
from supply_attendance import series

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


GRID = np.arange(1001)
COSTS = np.unique(np.r_[RATIOS, np.arange(3, 9.25, .25)])
# Attendance resamples can need higher costs, so leave no sparse stretch.
DENSE = np.unique(np.r_[COSTS, np.arange(9.5, 19, .5)])


def prep(values, step):
    # Exact ceil((sum/20) * (1+m)) on a 0.1 percentage point grid.
    return (values * (1000+step) + 19999) // 20000


def daily(site, total, actual, test):
    """Minimize each site's cumulative past loss before observing today's count."""
    scores = {}
    result = np.zeros((len(total), len(DENSE)), dtype=int)
    for i, (group, value, y) in enumerate(zip(site, total, actual)):
        if group not in scores:
            scores[group] = np.zeros((2, len(GRID)), dtype=np.int64)
        over, under = scores[group]
        options = prep(value, GRID)
        if test[i]:
            steps = np.argmin(over + DENSE[:, None]*under, axis=1)
            result[i] = options[steps]
        over += np.maximum(options-y, 0)
        under += np.maximum(y-options, 0)
    return result


def fixed(total, actual, train):
    x, y = total[train], actual[train]
    losses = []
    for step in GRID:
        delta = prep(x, step) - y
        over, under = np.maximum(delta, 0).sum(), np.maximum(-delta, 0).sum()
        losses.append([over + ratio*under for ratio in RATIOS])
    return np.column_stack([prep(total, step) for step in np.argmin(losses, axis=0)])


def app_buffer(records, predictions):
    """The app's automatic preparation when every diner takes 100 g.

    Mirrors src/forecast.ts and src/supply/decision.ts: scoring starts at the
    fourth lunch, uses the last 60 headcount errors and fills 100 g batches.
    Days when the app would withhold its estimate get no plan and add no error.
    """
    errors = []
    for i, ((day, _, actual), predicted) in enumerate(zip(records, predictions)):
        seen = [c for _, _, c in records[max(0, i-60):i]]
        withheld = bool(seen) and (
            (date.fromisoformat(day) - date.fromisoformat(records[i-1][0])).days > 180
            or not min(seen)/2 <= predicted <= max(seen)*2)
        past = [] if withheld else sorted(e for e in errors[-60:] if e is not None)
        n = len(past)
        yield [predicted + max(0, past[min(n, ceil((n+1) * r / (1+r)))-1])
               if n >= 5 else np.nan for r in DENSE]
        if i >= 3:
            errors.append(None if withheld else max(-predicted, actual-predicted))


def calibrate(sites, point, actual, corrected=False):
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
                rank = min(n, ceil((n + int(corrected)) * r / (1 + r)))
                batches[i, j] = ceil(p + max(0, past[rank-1]))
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


def comparison(site, curves, attendance=False):
    # Aggregate once per site. Identical draws keep each contrast paired.
    groups, index, sizes = np.unique(site, return_inverse=True, return_counts=True)
    draws = np.random.default_rng(20261220).integers(len(groups), size=(2000, len(groups)))
    weights = np.array([np.bincount(row, minlength=len(groups)) for row in draws])
    weights = np.vstack([np.ones(len(groups)), weights]) if len(groups)>1 else np.ones((1,1))
    weights /= (weights @ sizes)[:, None]
    samples = {}
    for name, values in curves.items():
        totals = np.array([values[index == i].sum(axis=0) for i in range(len(groups))])
        samples[name] = (weights @ totals.reshape(len(groups), -1)).reshape(len(weights), -1, 2)
    result = dict(sites=len(groups), ratios=RATIOS, frontier={})
    for name in ("daily", "dailyLast", "rolling", "ridge", "last", "local"):
        if name in samples:
            curve = samples[name][0]
            if name in ("daily", "dailyLast"):
                result[name + "Line"] = curve.round(5).tolist()
                curve = curve[np.searchsorted(DENSE if attendance else COSTS, RATIOS)]
            result["frontier"][name] = curve.round(5).tolist()

    contrasts = (
        ("rolling", "rolling", "daily"), ("dense", "rolling", "dense"),
        ("original", "rolling", "fixed"), ("corrected", "corrected", "daily"),
        ("ridge", "ridge", "daily"))
    if attendance:
        contrasts = [(k, k, "daily") for k in ("local", "last", "rolling", "ridge")]
        contrasts += [(k + "VsLast", k, "dailyLast") for k in ("local", "last")]
        contrasts += [("localVsBufferedLast", "local", "lastDense")]
    for name, candidate, reference in contrasts:
        if candidate not in samples:
            continue
        delta, *draws = [matched(point, curve) for point, curve in
                         zip(samples[candidate][:, RATIOS.index(4)], samples[reference])]
        item = dict(delta=round(delta, 5) if delta is not None else None)
        if len(groups) > 1:
            valid = [v for v in draws if v is not None]
            item.update(supported=len(valid),
                        ci=np.percentile(valid, [2.5, 97.5]).round(4).tolist()
                        if valid else None)
        result[name] = item
    return result


def by_site(site, curve, reference):
    """Matched difference inside each site and with each site left out."""
    ids = np.unique(site)
    at = RATIOS.index(4)
    def delta(rows):
        return matched(curve[rows][:, at].mean(axis=0), reference[rows].mean(axis=0))
    single = [d for i in ids if (d := delta(site == i)) is not None]
    without = [(delta(site != i), i) for i in ids]
    weakest, dropped = max(without)
    return dict(comparable=len(single), median=round(float(np.median(single)), 4),
                better=sum(d < 0 for d in single), leaveOneOut=round(weakest, 4),
                droppedMean=None, dropped=dropped)


def attendance_study(sites, site, days, actual, points, test, adaptive):
    local, last, buffered = [], [], dict(local=[], last=[])
    for records in sites.values():
        lunches = [(day, False, y) for day, y in sorted(records)]
        chosen = [p or 0 for p, _ in series(lunches, 60)]
        previous = [0] + [y for _, _, y in lunches[:-1]]
        for name, output, values in (("local", local, chosen), ("last", last, previous)):
            output.extend(values[20:])
            buffered[name].extend(list(app_buffer(lunches, values))[20:])
    local, last = np.array(local), np.array(last)
    point = dict(local=local, last=last, rolling=points["mean"], ridge=points["ridge"])
    batches = {k: calibrate(site, p, actual, corrected=True)[0] for k, p in point.items()}
    dense = {k: np.array(v) for k, v in buffered.items()}
    for name, values in dense.items():
        batches[name] = values[:, np.searchsorted(DENSE, RATIOS)]
    batches["lastDense"] = dense["last"]
    point["lastDense"] = last
    batches["daily"] = adaptive
    # The same daily percentage, applied to the previous count.
    batches["dailyLast"] = daily(site, last * 20, actual, test)
    point["dailyLast"] = last

    def period(mask):
        scores, curves = {}, {}
        for name, prep in batches.items():
            delta = prep[mask] - actual[mask, None]
            assert np.isfinite(delta).all()
            curves[name] = np.stack([np.maximum(delta, 0), np.maximum(-delta, 0)], axis=-1)
            if name == "lastDense":
                continue
            position = np.searchsorted(DENSE, 4) if name.startswith("daily") else RATIOS.index(4)
            over, under = curves[name][:, position].mean(axis=0)
            mae = np.abs(point.get(name, points["mean"])[mask]-actual[mask]).mean()
            scores[name] = dict(mae=round(float(mae), 4), pinball=round(float((over+4*under)/5), 4),
                                waste=round(float(over), 4), short=round(float(under), 4))
        comparison_data = comparison(site[mask], curves, attendance=True)
        if not np.array_equal(mask, test):
            for key in ("dailyLine", "dailyLastLine", "frontier"):
                del comparison_data[key]
        else:
            rows = site[mask]
            for key, reference in (("localVsLast", "dailyLast"), ("localVsBufferedLast", "lastDense")):
                detail = by_site(rows, curves["local"], curves[reference])
                detail["droppedMean"] = round(float(actual[mask][rows == detail.pop("dropped")].mean()), 1)
                comparison_data[key]["sites"] = detail
            gap = np.abs(local-actual)[mask] - np.abs(last-actual)[mask]
            _, index, sizes = np.unique(rows, return_inverse=True, return_counts=True)
            sums = np.bincount(index, gap)
            draws = np.random.default_rng(20261220).integers(len(sizes), size=(2000, len(sizes)))
            comparison_data["maeVsLast"] = dict(
                delta=round(float(gap.mean()), 4), better=int((sums < 0).sum()),
                ci=np.percentile(sums[draws].sum(axis=1)/sizes[draws].sum(axis=1), [2.5, 97.5]).round(4).tolist())
            comparison_data["meanDiners"] = round(float(actual[mask].mean()), 1)
        return dict(n=int(mask.sum()), start=str(min(days[mask])), end=str(max(days[mask])),
                    scores=scores, **comparison_data)

    return dict(all=period(test), before=period(test & (days < "2020-03-01")),
                pandemic=period(test & (days >= "2020-03-01")))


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
    frontier = daily(site, total, actual, test)
    adaptive = frontier[:, np.searchsorted(DENSE, COSTS)]
    score("daily", "mean", adaptive[:, np.searchsorted(COSTS, 4)])
    revised, _ = calibrate(site, base, actual, corrected=True)
    score("corrected", "mean", revised[:, RATIOS.index(4)])
    policies = dict(fixed=fixed_prep[test], daily=adaptive[test],
                    dense=prep(total[test, None], GRID), corrected=revised[test])
    for name, (batches, _) in predictions.items():
        score(name, name, np.ceil(points[name]))
        score(name+"Buffered", name, batches[:, RATIOS.index(4)])
        if name != "weekday":
            policies["rolling" if name == "mean" else name] = batches[test]
    curves = {}
    for name, values in policies.items():
        delta = values - actual[test, None]
        curves[name] = np.stack([np.maximum(delta, 0), np.maximum(-delta, 0)], axis=-1)
    result = dict(n=int(test.sum()), start=str(min(days[test])), end=str(max(days[test])),
                scores=scores, **comparison(site[test], curves))
    if ridge:
        result["attendance"] = attendance_study(sites, site, days, actual, points, test, frontier)
    return result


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
