"""Stream held-out photos and training-fold trees to the local Chromium check."""
from base64 import b64encode
import json
import sys
from zipfile import ZipFile

import numpy as np
from sklearn.model_selection import GroupKFold

from ingest import RAW, verify
from train import export_forest, forest, pixels, visual

verify()
rows = json.loads((RAW / "normalized.json").read_text())["id"]["rows"]
with ZipFile(RAW / "id.zip") as archive:
    if '--vision' in sys.argv:
        for fold in json.loads((RAW / 'held.json').read_text()):
            print(json.dumps(dict(head=fold['head'])))
            for i, prediction in zip(fold['indices'], fold['python'], strict=True):
                row = rows[i]
                photos = [b64encode(archive.read(row[k])).decode("ascii") for k in [2, 4]]
                print(json.dumps(dict(photos=photos, grams=row[3], actual=row[5]/row[3],
                                      python=prediction)))
        sys.exit()
    x = np.array([visual(pixels(archive, r[2]), pixels(archive, r[4])) for r in rows])
    y = np.array([r[5] / r[3] for r in rows])
    labels = [r[1] for r in rows]
    for tr, te in GroupKFold(n_splits=5).split(x, y, labels):
        model = forest(x[tr], y[tr])
        print(json.dumps(dict(trees=export_forest(model))))
        for i in te:
            row = rows[i]
            photos = [b64encode(archive.read(row[k])).decode("ascii") for k in [2, 4]]
            print(json.dumps(dict(photos=photos, grams=row[3], actual=y[i],
                                  python=float(model.predict(x[i:i+1])[0]))))
