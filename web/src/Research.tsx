import browser from "./research/browser.json";
import { useState } from "react";
import { num, type T } from "./ui";
import report from "./research/report.json";
import dishes from "./research/dishes.json";
import { pixels, features, predictShare, replay } from "./research/predict";

const { fi, se, id, tw } = report;

function ErrorBars({
  values,
  unit,
}: {
  values: [string, number][];
  unit: string;
}) {
  const max = Math.max(...values.map(([, v]) => v));
  return (
    <div className="grid gap-3 my-5">
      {values.map(([title, value], i) => (
        <div key={title}>
          <div className="row text-sm mb-1">
            <span>{title}</span>
            <b>
              {num(value, 2)} {unit}
            </b>
          </div>
          <div className="rounded-full bg-[#f1f4ef]">
            <div
              className="rounded-full h-2"
              style={{
                width: (100 * value) / max + "%",
                background:
                  i === values.length - 1 ? "var(--forest)" : "#adbdad",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function PhotoTrial({ t }: { t: T }) {
  const [before, setBefore] = useState<File>(),
    [after, setAfter] = useState<File>();
  const [grams, setGrams] = useState("");
  const [share, setShare] = useState<number>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  return (
    <form
      className="soft mt-4 grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!before || !after) return;
        setBusy(true);
        setError(false);
        setShare(undefined);
        try {
          const a = await pixels(before),
            b = await pixels(after);
          const x = features(a, b);
          if (x[44] === 0) throw Error();
          setShare(predictShare(x));
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{t("試算單一食物剩食比例", "Try a single dish")}</h3>
      <p>
        {t(
          "從同一角度拍餐前、餐後各一張。照片只在本機處理，不寫入午餐紀錄。",
          "Use the same angle before and after eating. Images stay on this device. Nothing is saved to your log.",
        )}
      </p>
      {[t("餐前照片", "Before eating"), t("餐後照片", "After eating")].map(
        (s, i) => (
          <label key={i} className="min-w-0">
            {s}
            <input
              type="file"
              accept="image/jpeg,image/webp,image/png"
              required
              disabled={busy}
              onChange={(e) => {
                (i === 0 ? setBefore : setAfter)(e.target.files?.[0]);
                setShare(undefined);
                setError(false);
              }}
            />
          </label>
        ),
      )}
      <label>
        {t("餐前食物淨重（g，選填）", "Starting food weight (g, optional)")}
        <input
          type="number"
          min="0.01"
          step="any"
          value={grams}
          onChange={(e) => setGrams(e.target.value)}
        />
      </label>
      <button
        type="submit"
        className="primary"
        disabled={busy || !before || !after}
      >
        {busy
          ? t("計算中", "Estimating…")
          : t("估算剩食", "Estimate leftovers")}
      </button>
      {error && (
        <p role="alert" className="error">
          {t(
            "請選兩張不同照片，每張不超過 12 MB。",
            "Choose two different JPEG, PNG or WebP images up to 12 MB each.",
          )}
        </p>
      )}
      {share !== undefined && (
        <output className="font-bold">
          {t("預估剩下", "Estimated remaining")} {num(share * 100)}%{" "}
          {+grams > 0 && Number.isFinite(+grams)
            ? " · " + num(share * +grams) + " g"
            : ""}
        </output>
      )}
      <small>
        {t(
          "不同瀏覽器縮圖可能影響結果。",
          "Other browsers may resize photos differently.",
        )}
      </small>
    </form>
  );
}

export default function Research({ t }: { t: T }) {
  const [index, choose] = useState(
    fi.daily.findIndex((d) => !fi.flagged.includes(d.date)),
  );
  const day = fi.daily[index];
  const [query, search] = useState("");
  const matches = dishes.filter(([name]) =>
    String(name).includes(query.trim()),
  );
  return (
    <>
      <p className="mb-5 max-w-3xl">
        {t(
          "以下使用公開資料，與你的紀錄分開。長條顯示平均絕對誤差，越短越準。這些測試無法證明校園已減少剩食。",
          "These tests use public data, separate from your log. Shorter bars mean smaller average absolute errors. Campus waste reduction still needs a field trial.",
        )}
      </p>
      <div className="research grid md:grid-cols-2 gap-5">
        <section className="card">
          <small>{t("芬蘭", "Finland")} · 2024–25</small>
          <h2>{t("每人餐盤剩食", "Plate waste per diner")}</h2>
          <p>
            {t(
              "同一所學校，前 135 天訓練，最後 20 天中有 18 天數值一致。",
              "One school. Trained on 135 days and tested on 18 consistent days out of the final 20.",
            )}
          </p>
          <ErrorBars
            unit="g"
            values={[
              [t("訓練期平均", "Training mean"), fi.primary.baseline],
              [t("菜單與星期迴歸", "Menu + weekday ridge"), fi.primary.model],
            ]}
          />
          <div className="soft my-3">
            <label>
              {t("重播測試日", "Replay a test day")}
              <select value={index} onChange={(e) => choose(+e.target.value)}>
                {fi.daily.map((d, i) => (
                  <option key={d.date} value={i}>
                    {d.date} · {t("菜單", "Menu")} {d.menu}
                    {fi.flagged.includes(d.date) ? " *" : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="row mt-3">
              <div>
                <small>{t("預測", "Predicted")}</small>
                <h3>{num(replay(day), 2)} g</h3>
              </div>
              <div>
                <small>{t("觀察", "Observed")}</small>
                <h3>{num(day.actual, 2)} g</h3>
              </div>
              <div>
                <small>{t("絕對誤差", "Abs. error")}</small>
                <h3>{num(Math.abs(day.actual - replay(day)), 2)} g</h3>
              </div>
            </div>
          </div>
          <p>
            *{" "}
            {t(
              "兩天欄位矛盾。含這兩天時，平均與模型誤差分別為",
              "Two days have conflicting fields. Including them gives errors of",
            )}{" "}
            {num(fi.all.baseline, 2)} g / {num(fi.all.model, 2)} g{" "}
            {t("（依公克欄）。", "(mean / model, using the grams column).")}
          </p>
          <a href="https://doi.org/10.5281/zenodo.20825233">
            Kuusisto, Latva &amp; Wilén · CC BY 4.0
          </a>
        </section>
        <section className="card">
          <small>{t("瑞典", "Sweden")} · 2010–20</small>
          <h2>{t("每餐到餐量", "Attendance per service")}</h2>
          <p>
            {t(
              "用 2018 年底前的資料訓練，逐日預測 2019–20 年的供餐日。餐盤數代表到餐量。",
              "Trained through 2018. Tested one service at a time in 2019–20, using plate counts as a proxy for attendance.",
            )}
          </p>
          <ErrorBars
            unit={t("盤", "plates")}
            values={[
              [t("前 20 次平均", "20-service mean"), se.primary.baseline],
              [t("前 5 次平均", "5-service mean"), se.primary.shortMean],
              [
                t("出席與日曆迴歸", "History + calendar ridge"),
                se.primary.model,
              ],
            ]}
          />
          <div className="soft mb-3">
            <h3>
              {num(se.primary.n)} {t("筆供餐日", "site-days")}
            </h3>
            <p>
              {t(
                "模型在 34 間餐廳中的 29 間優於前 20 次平均。",
                "The model beat the 20-service mean at 29 of 34 canteens.",
              )}
            </p>
            {se.yearly.map((s, i) => (
              <div className="row mt-2 text-sm" key={i}>
                <span>
                  {2019 + i} · n = {num(s.n)}
                </span>
                <b>
                  {num(s.model, 2)} {t("盤", "plates")}
                </b>
              </div>
            ))}
          </div>
          <p>
            {t(
              "僅評估已知供餐日。未匯入到餐紀錄或權重。",
              "Only known service days are included. The app contains aggregate results only.",
            )}
          </p>
          <a href="https://doi.org/10.17632/4zr5dwnbbv.2">
            Malefors · CC BY-NC 3.0
          </a>
        </section>
        <section className="card">
          <small>{t("印尼", "Indonesia")} · LeFood-Set</small>
          <h2>{t("餐前與餐後影像", "Leftover share from two photos")}</h2>
          <p>
            {t(
              "514 組照片，依 34 種食物分五折驗證，每次都測試未見過的食物類別。",
              "514 pairs across 34 food labels. Each of five folds tests foods excluded from training.",
            )}
          </p>
          <ErrorBars
            unit={t("個百分點", "pp")}
            values={[
              [t("訓練中位數", "Training median"), id.primary.baseline],
              ["Extra Trees · Python", id.primary.model],
              ["Extra Trees · Chromium", browser.shareMAE],
            ]}
          />
          <p>
            {t(
              `已知起始重量時，Chromium 平均誤差為 ${num(browser.gramsMAE, 2)} g，Python 為`,
              `With starting weights, error averaged ${num(browser.gramsMAE, 2)} g in Chromium. Python averaged`,
            )}{" "}
            {num(id.grams.model, 2)} g.
          </p>
          <p className="mt-2 font-semibold">
            {t(
              `Chromium 有 ${browser.errorsOver30pp} / ${browser.pairs} 組誤差超過 30 個百分點，請勿以此取代秤重。`,
              `In Chromium, ${browser.errorsOver30pp} of ${browser.pairs} estimates missed by more than 30 percentage points. Use a scale for records.`,
            )}
          </p>
          <PhotoTrial t={t} />
          <a href="https://doi.org/10.17632/cchsk79jkt.1">
            Sari, Wani &amp; Nakazawa · CC BY 4.0
          </a>
        </section>
        <section className="card">
          <small>{t("台灣 · 新竹縣", "Taiwan · Hsinchu County")} · 2018</small>
          <h2>{t("校園菜單索引", "School menu index")}</h2>
          <p>
            {num(tw.menuDays)}{" "}
            {t(
              "個學校供餐日，涵蓋 131 校。菜單出現次數無法代表剩食量。",
              "school-days across 131 schools. Menu frequency cannot tell us how much food went to waste.",
            )}
          </p>
          <label className="block mt-4">
            {t(
              "搜尋午餐紀錄可用的 500 個原文菜名",
              "Search 500 original dish names used in Lunch log",
            )}
            <input
              lang="zh-Hant"
              type="search"
              placeholder="白飯"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="row my-3">
            <small>
              {matches.length} {t("項結果", "matches")}
            </small>
            <small>{t("學校供餐日", "School-days")}</small>
          </div>
          <ul className="max-h-80 overflow-auto">
            {matches.map(([name, count]) => (
              <li className="row py-2 border-t border-[#e1e6dd]" key={name}>
                <span lang="zh-Hant">{name}</span>
                <b>{num(Number(count))}</b>
              </li>
            ))}
          </ul>
          <a href="https://data.gov.tw/dataset/88379">
            {t("教育部", "Ministry of Education")} · Open Government Data
            License 1.0
          </a>
        </section>
      </div>
    </>
  );
}
