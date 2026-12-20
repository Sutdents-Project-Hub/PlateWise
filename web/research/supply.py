"""Chronological attendance simulation. Only aggregate scores are exported."""
from collections import defaultdict
from datetime import date
import json
from math import ceil
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent


def evaluate(sites, start):
    scores = defaultdict(list)
    days = []
    for records in sites.values():
        errors = defaultdict(list)
        history = []
        for day, count in sorted(records):
            weekday = date.fromisoformat(day).weekday()
            if len(history) >= 20:
                recent = history[-20:]
                same = [n for w, n in recent if w == weekday]
                base = sum(n for w, n in recent) / 20
                calendar = sum(same) / len(same) if same else base
                if day >= start and len(errors["mean"]) >= 5:
                    days.append(day)
                for name, point in (("mean", base), ("weekday", calendar)):
                    past = errors[name][-60:]
                    if day >= start and len(past) >= 5:
                        n = len(past)
                        radius = sorted(map(abs, past))[ceil(.8 * (n + 1)) - 1]
                        covered = abs(count - point) <= radius
                        buffer = max(0, sorted(past)[ceil(.8 * n) - 1])
                        for suffix, extra in (("", 0), ("Buffered", buffer)):
                            delta = ceil(point + extra) - count
                            waste, short = max(delta, 0), max(-delta, 0)
                            scores[name + suffix].append(
                                (abs(point-count), (waste+4*short)/5,
                                 100*covered, waste, short))
                    errors[name].append(count - point)
            history.append((weekday, count))
    result = {}
    for name, values in scores.items():
        assert len(values) == len(days)
        result[name] = dict(zip(("mae", "pinball", "coverage", "waste", "short"),
                                [round(sum(v)/len(v), 3) for v in zip(*values)]))
    return dict(n=len(days), start=min(days), end=max(days), scores=result)


if __name__ == "__main__":
    raw = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / ".raw"
    data = json.loads((raw / "normalized.json").read_text())
    fi = {0: [(day, diners) for day, _, diners, *_ in data["fi"]["rows"]]}
    se = defaultdict(list)
    for site, day, count in data["se"]["rows"]:
        se[site].append((day, count))
    report = dict(finland=evaluate(fi, "2025-03-17"),
                  sweden=evaluate(se, "2019-01-01"))
    (ROOT.parent / "src/supply/evidence.json").write_text(
        json.dumps(report, indent=2) + "\n")
