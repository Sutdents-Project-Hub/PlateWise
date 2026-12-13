"""Fit independent models. Publish aggregates, not student records or photos."""
from collections import defaultdict
from datetime import date
from io import BytesIO
from hashlib import sha256
import json
from zipfile import ZipFile

import numpy as np
from PIL import Image, ImageOps
from sklearn.ensemble import ExtraTreesRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold

from ingest import ROOT, RAW, verify

OUT = ROOT.parent / 'src' / 'research'
SEED = 20261213


def rounded(value):
    return round(float(value), 4)


def mae(y, pred):
    return rounded(np.mean(np.abs(np.asarray(y) - pred)))


def scores(y, baseline, pred):
    return dict(n=len(y), baseline=mae(y, baseline), model=mae(y, pred))


def finnish(ds):
    rows = ds["rows"]
    days = [date.fromisoformat(r[0]) for r in rows]
    x = np.array([[float(menu == i) for i in range(1,26)] +
                  [float(d.weekday() == i) for i in range(5)]
                  for (_, menu, *_), d in zip(rows, days)])
    assert all(d.weekday() < 5 for d in days) and np.all(x.sum(axis=1)==2)
    assert max(days[:135]) < min(days[135:])
    y = np.array([r[3]/r[2] for r in rows])
    base = y[:135].mean()
    reg = Ridge(alpha=5).fit(x[:135], y[:135])
    pred = np.maximum(0,reg.predict(x[135:]))
    flagged = set(ds['mismatchedRates']+ds['mismatchedUnits'])
    clean = np.array([r[0] not in flagged for r in rows[135:]])
    return dict(train=135, start=rows[0][0], cutoff=rows[134][0], end=rows[-1][0],
                primary=scores(y[135:][clean],base,pred[clean]),
                all=scores(y[135:],base,pred), flagged=sorted(flagged),
                daily=[dict(date=r[0], menu=r[1], actual=rounded(v), forecast=rounded(p))
                       for r,v,p in zip(rows[135:],y[135:],pred)],
                mean=rounded(base), intercept=rounded(reg.intercept_),
                coefficients=[rounded(c) for c in reg.coef_])


def swedish(ds):
    # Build features before observing the target. Relative scale avoids school ID memorization.
    history = defaultdict(list)
    x, y, dates, scales, recent, sites = [], [], [], [], [], []
    for code, day, total in ds["rows"]:
        d = date.fromisoformat(day)
        prev = history[code]
        if len(prev) >= 20:
            assert prev[-1][0] < d
            counts = np.array([v for _,v in prev[-20:]],dtype=float)
            scale = counts.mean()
            week = counts[-5:].mean()
            x.append([counts[-1]/scale, week/scale, counts.std()/scale,
                      min((d-prev[-1][0]).days, 30)/30] +
                     [int(i==d.weekday()) for i in range(7)] +
                     [int(i==d.month) for i in range(1,13)])
            scales.append(scale)
            recent.append(week)
            dates.append(day)
            sites.append(code)
            y.append(total)
        prev.append((d,total))
    x,y,dates,scales,recent,sites = map(np.asarray,(x,y,dates,scales,recent,sites))
    train = dates < "2019-01-01"
    test = ~train
    reg = Ridge(alpha=20).fit(x[train], y[train]/scales[train])
    out = np.maximum(reg.predict(x[test])*scales[test], 0)
    def result(mask):
        return dict(**scores(y[test][mask],scales[test][mask],out[mask]),
                    shortMean=mae(y[test][mask],recent[test][mask]))
    valid_sites = set(sites[test])
    return dict(train=int(train.sum()), start=min(dates[train]), cutoff=max(dates[train]),
                end=max(dates[test]), first=min(dates[test]), sites=len(valid_sites),
                unique=len(ds['rows']), duplicates=ds['duplicateRows'], raw=ds['raw'],
                primary=result(np.ones(len(out),dtype=bool)),
                yearly=[result(np.char.startswith(dates[test],year)) for year in ['2019','2020']],
                siteWins=sum(int(result(sites[test]==code)['model'] < result(sites[test]==code)['baseline'])
                             for code in valid_sites))


def pixels(archive, path):
    with Image.open(BytesIO(archive.read(path))) as im:
        rgb = ImageOps.exif_transpose(im).convert('RGB')
        return np.asarray(rgb.resize((64,64),Image.Resampling.BILINEAR),dtype=float)


def visual(a,b):
    # Use normalized color, texture and edge summaries instead of image identifiers.
    def describe(img):
        r,g,bl = img.reshape(-1,3).T / 255
        gray = (r+g+bl)/3
        chroma = np.maximum.reduce([r,g,bl])-np.minimum.reduce([r,g,bl])
        edge = np.abs(np.diff(gray.reshape(64,64),axis=1))
        return np.array([r.mean(),g.mean(),bl.mean(), gray.std(), chroma.mean(),
                         (chroma>.15).mean(), (gray<.5).mean(), edge.mean(),
                         (edge>.12).mean(), (r-g).mean(), (g-bl).mean()])
    u,v = describe(a),describe(b)
    return np.r_[u,v,v-u,(v+.01)/(u+.01),np.mean(abs(a-b))/255]


def forest(x,y):
    return ExtraTreesRegressor(n_estimators=64, max_depth=6, min_samples_leaf=3,
                               random_state=SEED,n_jobs=1).fit(x,y)


def export_forest(model):
    # Flat trees with left, right, feature and threshold (or leaf value).
    trees=[]
    for est in model.estimators_:
        t=est.tree_
        trees.append([[int(l),int(r),int(f),round(float(v if l<0 else cut),8)]
                      for l,r,f,cut,v in zip(t.children_left,t.children_right,t.feature,
                                             t.threshold,t.value[:,0,0])])
    return trees


def indonesian(ds):
    with ZipFile(RAW/'id.zip') as archive:
        x=np.array([visual(pixels(archive,row[2]),pixels(archive,row[4])) for row in ds['rows']])
    groups=np.array([row[1] for row in ds['rows']])
    start=np.array([row[3] for row in ds['rows']])
    end=np.array([row[5] for row in ds['rows']])
    y=end/start
    tested=np.zeros(len(x))
    pred=np.empty_like(y)
    base=np.empty_like(y)
    folds=[]
    for tr,te in GroupKFold(n_splits=5).split(x,y,groups):
        assert set(groups[tr]).isdisjoint(groups[te])
        reg=forest(x[tr], y[tr])
        pred[te]=reg.predict(x[te])
        base[te]=np.median(y[tr])
        tested[te]+=1
        folds.append(scores(100*y[te],100*base[te],100*pred[te]))
    assert np.all(tested==1)
    full=forest(x,y)
    trees=export_forest(full)
    write('trees',dict(trees=trees,check=dict(features=x[0].tolist(), prediction=float(full.predict(x[:1])[0]))))
    return dict(classes=len(set(groups)), pairs=len(y), missing=ds['missing'], invalid=ds['invalid'],
                primary=scores(y*100,base*100,pred*100), grams=scores(end,base*start,pred*start),
                folds=folds)


def write(name, data):
    (OUT/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,allow_nan=False,
                                              separators=(',',':'))+'\n',encoding='utf8')


if __name__=='__main__':
    verify()
    OUT.mkdir(exist_ok=True)
    datasets=json.loads((RAW/'normalized.json').read_text(encoding='utf8'))
    tw=datasets['tw']
    # Bundle the 500 most common dish names, retaining original spelling.
    write('dishes',tw['dishes'][:500])
    report=dict(fi=finnish(datasets['fi']),se=swedish(datasets['se']),id=indonesian(datasets['id']),
                tw={**tw,'dishes':len(tw['dishes'])},
                manifest=sha256((ROOT/'sources.json').read_bytes()).hexdigest())
    write('report',report)
    for k in ['fi','se','id','tw']:
        print(k,{n:v for n,v in report[k].items() if n not in ['daily','coefficients']})
