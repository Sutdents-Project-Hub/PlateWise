import browser from "./research/browser.json";
import { useState } from "react";
import { num, local, type T } from "./ui";
import report from "./research/report.json";
import dishes from "./research/dishes.json";
import { PhotoAssist } from "./vision/PhotoAssist";
import type { PickResult } from "./vision/predict";
import clipBrowser from "./vision/browser.json";
import external from "./vision/external.json";
import scores from "./vision/scores.json";
import recognition from "./vision/recognition.json";
import { replay } from "./research/predict";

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
  const [confirmed, confirm] = useState<PickResult>();
  const [restricted, restrict] = useState(false);
  const pct = (n: number, total: number) => num((100 * n) / total) + "%";
  return (
    <div className="grid gap-3 mt-4 min-w-0">
      <details>
        <summary>
          {t("五折誤差與失敗案例", "Fold ranges and large misses")}
        </summary>
        {Object.entries(scores).map(([name, m]) => (
          <p key={name} className="mt-2">
            <b>
              {name === "trees"
                ? "Extra Trees"
                : name === "clip"
                  ? "CLIP"
                  : "DINOv2"}
            </b>{" "}
            · {num(Math.min(...m.folds), 2)}–{num(Math.max(...m.folds), 2)}{" "}
            {t("個百分點", "pp")} · {m.misses}/{m.n} ({pct(m.misses, m.n)}){" "}
            {t("超過 30 個百分點", "over 30 pp")}
          </p>
        ))}
        <p className="mt-2">
          {t(
            "以上為 Python 結果。DINOv2 的誤差較低，瀏覽器採用 CLIP 以共用菜名辨識模型。",
            "Python results. DINOv2 had lower error. The browser uses CLIP so one download also supports dish suggestions.",
          )}
        </p>
      </details>
      <details>
        <summary>
          {t("菜名辨識有多準？", "How often did dish suggestions match?")}
        </summary>
        <p className="mt-2">
          {t(
            "五選一菜單為模擬，兩組照片都不是台灣校餐。下列為未拒答前的第一名／前三名命中率。",
            "Five-item menus were simulated. Neither set shows Taiwanese school lunches. Rates show top 1 / top 3 before abstention.",
          )}
        </p>
        {[external, recognition].map((set) => (
          <div key={set.menu.n} className="mt-3">
            <b>
              {set === external
                ? t(
                    "Open Images · 103 張，11 類",
                    "Open Images · 103 photos, 11 categories",
                  )
                : t(
                    "印尼 · 370 張，9 大類",
                    "Indonesia · 370 photos, 9 broad categories",
                  )}
            </b>
            {Object.values(set).map((r) => (
              <div key={r.classes} className="mt-2">
                <p>
                  {r.classes === 5
                    ? t("五選一", "Menu of five")
                    : t("32 種食物", "All 32 foods")}{" "}
                  · {pct(r.top1, r.n)} / {pct(r.top3, r.n)}
                </p>
                <p>
                  {t(
                    `提出 ${r.accepted} 次建議，答對 ${r.correct} 次。`,
                    `${r.correct} of ${r.accepted} suggestions matched.`,
                  )}
                  {r.unmapped > 0 &&
                    t(
                      `另有 ${r.unmapped} 張無對應，仍對 ${r.unmappedAccepted} 張提出建議。`,
                      ` Also suggested a dish for ${r.unmappedAccepted} of ${r.unmapped} unmapped photos.`,
                    )}
                </p>
              </div>
            ))}
          </div>
        ))}
        <a href="https://storage.googleapis.com/openimages/web/download_v7.html">
          Open Images V7 · CC BY
        </a>
      </details>
      <label className="check">
        <input
          type="checkbox"
          checked={restricted}
          onChange={(e) => {
            restrict(e.target.checked);
            confirm(undefined);
          }}
        />
        {t("限示範菜單（切換會清除照片）", "Demo menu only (clears photos)")}
      </label>
      <PhotoAssist
        t={t}
        menu={
          restricted
            ? ["Rice", "Stir-fried cabbage", "Teriyaki chicken", "Tomato & egg"]
            : []
        }
        onPick={confirm}
      />
      {confirmed && (
        <p role="status">
          {t("上次確認，未存入紀錄", "Last confirmation, unsaved")} ·{" "}
          {confirmed.dish ? local(confirmed.dish, t) : t("不確定", "Not sure")}{" "}
          · {num((confirmed.share ?? 0) * 100)}%
        </p>
      )}
    </div>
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
              ["DINOv2 · Python", scores.dino.mae],
              ["CLIP · Python", scores.clip.mae],
              ["CLIP · Chromium", clipBrowser.shareMAE],
            ]}
          />
          <p className="font-semibold">
            {t(
              `Chromium 有 ${browser.errorsOver30pp} 組顏色估算、${clipBrowser.errorsOver30pp} 組 CLIP 估算誤差超過 30 個百分點（各 ${browser.pairs} 組）。`,
              `In Chromium, ${browser.errorsOver30pp} colour and ${clipBrowser.errorsOver30pp} CLIP estimates missed by over 30 points out of ${browser.pairs} pairs each.`,
            )}
          </p>
          <p className="mt-2">
            {t(
              `CLIP 以 80% 涵蓋率校準，實際涵蓋 ${clipBrowser.covered}/${clipBrowser.pairs} 組。提供餐前淨重時，平均誤差為 ${num(clipBrowser.gramsMAE, 2)} g。紀錄請用秤重值。`,
              `CLIP ranges targeted 80% coverage and included ${clipBrowser.covered}/${clipBrowser.pairs} measured shares. With starting weights, error averaged ${num(clipBrowser.gramsMAE, 2)} g. Use a scale for records.`,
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
