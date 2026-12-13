"""Verify public source files and normalize four independent datasets."""
from collections import Counter, defaultdict
import csv
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import subprocess
from zipfile import ZipFile

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parent
RAW = ROOT / ".raw"
MANIFEST = json.loads((ROOT / "sources.json").read_text())


def verify():
    RAW.mkdir(exist_ok=True)
    for name, info in MANIFEST.items():
        path = RAW / name
        if not path.exists():
            tmp = path.with_suffix(".part")
            subprocess.run(["curl", "-fLsS", "--retry", "2", "--max-time", "360",
                            "--proto", "=https", info["url"], "-o", str(tmp)], check=True)
            if sha256(tmp.read_bytes()).hexdigest() != info["sha256"]:
                raise ValueError(f"{name}: publisher file changed, check before repinning.")
            tmp.replace(path)
        if sha256(path.read_bytes()).hexdigest() != info["sha256"]:
            raise ValueError(f"{name}: checksum mismatch")


def sheet(source):
    book = load_workbook(source, read_only=True, data_only=True)
    try:
        yield from book.active.values
    finally:
        book.close()


def workbook(archive, name):
    matches = [f for f in archive.namelist() if f.endswith("/" + name)]
    if len(matches) != 1:
        raise ValueError(name)
    return sheet(BytesIO(archive.read(matches[0])))


def finland():
    rows = sheet(RAW / "fin.xlsx")
    assert next(rows)[:4] == ("DATE", "MENU", "KSW kg", "PW kg")
    days, discrepancies, missing, units = [], [], [], []
    for date, menu, kitchen, kg, grams, diners, published, *_ in rows:
        if date is None:
            continue
        day = date.date().isoformat()
        assert diners > 0 and grams >= 0
        if abs(kg*1000 - grams) >= .01:
            units.append(day)
        if abs(grams/diners - published) >= .01:
            discrepancies.append(day)
        if kitchen is None:
            missing.append(day)
        days.append([day, menu, diners, grams, kitchen])
    assert len(days) == len({r[0] for r in days}) == 155 and days == sorted(days)
    return dict(rows=days, mismatchedRates=discrepancies, missingKitchen=missing, mismatchedUnits=units)


def sweden():
    # Ambiguous same-site days are not silently summed or treated as separate days.
    records = defaultdict(list)
    raw = 0
    with ZipFile(RAW / "se.zip") as archive:
        for name in ["PreschoolData.xlsx", "SchoolData.xlsx"]:
            rows = workbook(archive, name)
            assert next(rows)[6] == "Total"
            for _, code, date, _, _, _, count, *_ in rows:
                raw += 1
                if isinstance(count, (int, float)) and count > 0:
                    records[(code, date.date().isoformat())].append(count)
    unique = [[code, date, v[0]] for (code, date), v in sorted(records.items()) if len(v) == 1]
    positive = sum(map(len, records.values()))
    return dict(rows=unique, raw=raw, positive=positive, duplicateRows=positive-len(unique))


def taiwan():
    # One dish occurrence per school and day, not a serving count.
    entries = set()
    source = 0
    for name in MANIFEST:
        if not name.startswith("tw"):
            continue
        with (RAW/name).open(encoding="utf-8-sig", newline="") as f:
            rows = csv.reader(f)
            assert next(rows)[-2:] == ["供餐日期", "菜色名稱"]
            for county, area, school, date, dish in rows:
                source += 1
                dish = dish.strip()
                if dish and dish != "調味料" and school and date:
                    day = datetime.strptime(date.strip(), "%Y%m%d").date().isoformat()
                    entries.add((county, area, school, day, dish))
    counts = Counter(r[-1] for r in entries)
    menus = sorted({r[:-1] for r in entries})
    dates = sorted(set(r[-2] for r in entries))
    return dict(raw=source, entries=len(entries), schools=len({m[:3] for m in menus}),
                menuDays=len(menus), start=dates[0], end=dates[-1],
                dishes=sorted(counts.items(), key=lambda item: (-item[1], item[0])))


def images(archive):
    pairs, missing, invalid = [], 0, 0
    paths = {Path(n).name: n for n in archive.namelist()}
    rows = workbook(archive, "data_original.xlsx")
    assert next(rows)[0] == "ID"
    seen = set()
    for uid, name, pre, weight, post, left, *_ in rows:
        if uid is None:
            continue
        if pre not in paths or post not in paths:
            missing += 1
            continue
        if not 0 <= left <= weight or weight <= 0:
            invalid += 1
            continue
        for filename in [pre, post]:
            digest = sha256(archive.read(paths[filename])).hexdigest()
            if digest in seen:
                raise ValueError(f"Duplicate image {filename}")
            seen.add(digest)
        pairs.append([uid, name.strip().casefold(), paths[pre], weight, paths[post], left])
    return dict(rows=pairs, missing=missing, invalid=invalid)


if __name__ == "__main__":
    verify()
    with ZipFile(RAW / "id.zip") as archive:
        sets = dict(fi=finland(), se=sweden(), tw=taiwan(), id=images(archive))
    for k, v in sets.items():
        print(k, {name:len(value) if name in ("rows","dishes") else value for name,value in v.items()})
    (RAW/"normalized.json").write_text(json.dumps(sets, ensure_ascii=False),encoding="utf8")
