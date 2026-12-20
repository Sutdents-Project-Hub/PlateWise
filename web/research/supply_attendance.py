"""Walk-forward local attendance selection. No coefficients leave a school."""
from collections import defaultdict
from datetime import date
import json
from math import ceil
from pathlib import Path
import sys

METHODS = ("five", "twenty", "last", "weekday", "event", "blend")


def average(counts):
    return (2*sum(counts)+len(counts)) // (2*len(counts))


def series(records, window):
    past, losses = [], []
    for day, event, actual in records:
        dow = date.fromisoformat(day).weekday()
        if len(past) < 5:
            point = past[-1][2] if past else None
            method = "fallback"
        else:
            recent = past[-20:]
            counts = [v for _, _, v in recent]
            same = [v for d, _, v in recent if d == dow]
            like = [v for _, e, v in recent if e == event]
            five = average(counts[-5:])
            options = [five, average(counts), counts[-1],
                       average(same) if len(same) >= 2 else five,
                       average(like) if len(like) >= 3 else five,
                       average([five, counts[-1]])]
            winner = 0
            if len(losses) >= 10:
                scores = list(map(sum, zip(*losses[-window:])))
                winner = scores.index(min(scores))
            point, method = options[winner], METHODS[winner]
            losses.append([abs(p-actual) for p in options])
        yield point, method
        past.append((dow, event, actual))


def tune(rows):
    groups = defaultdict(list)
    for site, day, count in rows:
        if day < "2019-01-01":
            groups[site].append((day, False, count))
    for window in [10, 20, 40, 60]:
        errors = []
        for records in groups.values():
            records.sort()
            for i, (prediction, _) in enumerate(series(records, window)):
                if i >= 25 and records[i][0] >= "2017-01-01":
                    errors.append(abs(prediction-records[i][2]))
        print(window, len(errors), sum(errors)/len(errors))
    # Buffer form at 4:1. Power 0 keeps errors in diners, 1 scales with the crowd.
    for power in (0, .5, 1):
        loss = total = 0
        for records in groups.values():
            errors = []
            for i, (p, _) in enumerate(series(records, 60)):
                day, _, actual = records[i]
                if i >= 25 and day >= "2017-01-01":
                    past = sorted(errors[-60:])
                    rank = min(len(past), ceil(.8*(len(past)+1)))
                    prep = ceil(round(p + max(0, past[rank-1]*p**power), 6))
                    loss += max(prep-actual, 4*(actual-prep)) / 5
                    total += 1
                if i >= 3:
                    errors.append((actual-p)/p**power)
        print("buffer", power, total, round(loss/total, 4))


if __name__ == "__main__":
    raw = Path(sys.argv[1]) if len(sys.argv)>1 else Path(__file__).parent / ".raw"
    tune(json.loads((raw / "normalized.json").read_text())["se"]["rows"])
