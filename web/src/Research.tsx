import browser from "./research/browser.json";
import { useState } from "react";
import { SupplyEvidence } from "./supply/SupplyEvidence";
import { num, local, Modal, type T } from "./ui";
import report from "./research/report.json";
import dishes from "./research/dishes.json";
import { PhotoAssist, samples } from "./vision/PhotoAssist";
import type { PickResult } from "./vision/predict";
import clipBrowser from "./vision/browser.json";
import external from "./vision/external.json";
import scores from "./vision/scores.json";
import recognition from "./vision/recognition.json";
import { replay } from "./research/predict";

const { fi, se, id, tw } = report;
const { segments, decileTrial } = scores.clip;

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
          <div className="rounded-full bg-[var(--well)]">
            <div
              className="rounded-full h-2"
              style={{
                width: (100 * value) / max + "%",
                background:
                  i === values.length - 1 ? "var(--forest)" : "var(--steel)",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// The pair with about half the food left, shown as an example.
const example = samples[1];
const pct = (n: number, total: number) => num((100 * n) / total) + "%";

function PhotoTrial({ t }: { t: T }) {
  const [confirmed, confirm] = useState<PickResult>();
  const [restricted, restrict] = useState(false);
  return (
    <div className="grid gap-3 mt-4 min-w-0">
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
  const [trial, showTrial] = useState(false);
  const [dataset, setDataset] = useState(0);
  const [index, choose] = useState(
    fi.daily.findIndex((d) => !fi.flagged.includes(d.date)),
  );
  const day = fi.daily[index];
  const [query, search] = useState("");
  const matches = dishes.filter(([name]) =>
    String(name).includes(query.trim()),
  );
  return (
    <div className="research grid gap-5">
      <p>
        {t(
          "公開資料測試，與你的紀錄分開。照片只能估算比例，備餐模擬不能證明校園已減廢。",
          "Public data, separate from your log. Photos estimate shares. A field trial is still needed to measure waste reduction.",
        )}
        <button
          className="text-[var(--forest)] lg:hidden! block! min-h-10"
          onClick={() => document.getElementById("supply-evidence")?.focus()}
        >
          {t("查看瑞典備餐模擬", "View the Swedish preparation simulation")}
        </button>
      </p>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <section className="card min-w-0">
          <small>{t("印尼", "Indonesia")} · LeFood-Set</small>
          <h2>{t("餐前與餐後影像", "Leftover share from two photos")}</h2>
          <figure className="photoPair">
            {(
              [
                ["before", t("餐前", "Before")],
                ["after", t("餐後", "After")],
              ] as const
            ).map(([side, label]) => (
              <span key={side}>
                <img
                  src={`${import.meta.env.BASE_URL}samples/${example.id}-${side}.jpg`}
                  alt=""
                  loading="lazy"
                  onError={(e) => e.currentTarget.remove()}
                />
                {label}
              </span>
            ))}
            <figcaption>
              {t("秤重結果：剩下", "Weighed result:")}{" "}
              <b>
                {num(100 * example.measured, 0)}%{t("", " left")}
              </b>
            </figcaption>
          </figure>
          <p>
            {t(
              "514 組，依 34 種食物分五折。Chromium 平均絕對誤差，越低越好。",
              "514 pairs, five folds grouped by 34 foods. Lower mean absolute error in Chromium is better.",
            )}
          </p>
          <ErrorBars
            unit={t("個百分點", "pp")}
            values={[
              [t("顏色模型", "Colour trees"), browser.shareMAE],
              [t("影像模型 · CLIP", "Vision · CLIP"), clipBrowser.shareMAE],
            ]}
          />
          <p>
            {t(
              `誤差超過 30 點的案例從 ${browser.errorsOver30pp} 組降到 ${clipBrowser.errorsOver30pp} 組。`,
              `Misses over 30 points fell from ${browser.errorsOver30pp} to ${clipBrowser.errorsOver30pp}.`,
            )}
          </p>
          <div className="soft my-3">
            <h3>
              {t(
                "剩一部分時較難估算",
                "Partial portions are harder to estimate",
              )}
            </h3>
            <p>
              {t(
                "實際剩食比例與 CLIP 誤差（Python）",
                "Measured share and CLIP error (Python)",
              )}
            </p>
            <table className="w-full text-sm text-right my-2 tabular-nums">
              <thead>
                <tr>
                  <th className="text-left">{t("剩下", "Left")}</th>
                  <th>{t("組數", "Pairs")}</th>
                  <th>{t("誤差（點）", "MAE (pp)")}</th>
                  <th>{t(">30 點", ">30 pp")}</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(segments).map((row, i) => (
                  <tr key={i} className="border-t border-[var(--line)]">
                    <th className="py-1 text-left">
                      {["≤10%", "10–90%", "≥90%"][i]}
                    </th>
                    <td>{row.n}</td>
                    <td>{num(row.mae, 2)}</td>
                    <td>{row.misses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              {t(
                `中段僅 ${segments.middle.covered}/${segments.middle.n} 組落在估計範圍。剩下至少 90% 時，平均低估 ${num(-segments.high.bias)} 點。`,
                `Ranges covered just ${segments.middle.covered}/${segments.middle.n} middle cases. At 90% or more left, estimates averaged ${num(-segments.high.bias)} points too low.`,
              )}
            </p>
          </div>
          <button className="primary" onClick={() => showTrial(true)}>
            {t("試算一道菜", "Try a single dish")}
          </button>
          <div className="mt-3 grid gap-2">
            <details>
              <summary>
                {t("五折誤差與失敗案例", "Fold ranges and large misses")}
              </summary>
              <ErrorBars
                unit={t("個百分點", "pp")}
                values={[
                  [t("訓練中位數", "Training median"), id.primary.baseline],
                  ["Extra Trees · Python", id.primary.model],
                  ["DINOv2 · Python", scores.dino.mae],
                  ["CLIP · Python", scores.clip.mae],
                ]}
              />
              {Object.entries(scores).map(([name, m]) => (
                <p key={name} className="mt-2">
                  <b>
                    {name === "trees"
                      ? "Extra Trees"
                      : name === "clip"
                        ? "CLIP"
                        : "DINOv2"}
                  </b>{" "}
                  · {num(Math.min(...m.folds), 2)}–
                  {num(Math.max(...m.folds), 2)} {t("個百分點", "pp")} ·{" "}
                  {m.misses}/{m.n} ({pct(m.misses, m.n)}){" "}
                  {t("超過 30 個百分點", "over 30 pp")}
                </p>
              ))}
              <p className="mt-2">
                {t(
                  "以上為 Python 結果。DINOv2 的誤差較低，瀏覽器採用 CLIP 以共用菜名辨識模型。",
                  "Python results. DINOv2 had lower error. The browser uses CLIP so one download also supports dish suggestions.",
                )}
              </p>
              <p className="mt-2">
                {t(
                  `依預測每 10 點分段校正，中段誤差升至 ${num(decileTrial.segments.middle.mae, 2)} 點，超過 30 點的有 ${decileTrial.segments.middle.misses} 組，未採用。`,
                  `Adjusting each 10-point prediction band raised middle error to ${num(decileTrial.segments.middle.mae, 2)} points with ${decileTrial.segments.middle.misses} large misses. We kept the original head.`,
                )}
              </p>
              <p className="mt-2">
                {t(
                  `CLIP 以 80% 涵蓋率校準，實際涵蓋 ${clipBrowser.covered}/${clipBrowser.pairs} 組。提供餐前淨重時，平均誤差為 ${num(clipBrowser.gramsMAE, 2)} g。紀錄請用秤重值。`,
                  `CLIP ranges targeted 80% coverage and included ${clipBrowser.covered}/${clipBrowser.pairs} measured shares. With starting weights, error averaged ${num(clipBrowser.gramsMAE, 2)} g. Use a scale for records.`,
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
          </div>
          <a href="https://doi.org/10.17632/cchsk79jkt.1">
            Sari, Wani &amp; Nakazawa · CC BY 4.0
          </a>
        </section>
        <div className="min-w-0" id="supply-evidence" tabIndex={-1}>
          <SupplyEvidence t={t} />
        </div>
      </div>
      {trial && (
        <Modal
          title={t("照片輔助", "Photo assist")}
          t={t}
          close={() => showTrial(false)}
        >
          <PhotoTrial t={t} />
        </Modal>
      )}
      <details className="card min-w-0">
        <summary className="text-base font-bold">
          {t(
            "更多資料 · 芬蘭重播、瑞典到餐量、台灣菜單",
            "Explore Finnish days, Swedish attendance and Taiwanese menus",
          )}
        </summary>
        <div className="flex gap-2 my-4 flex-wrap">
          {[t("芬蘭", "Finland"), t("瑞典", "Sweden"), t("台灣", "Taiwan")].map(
            (name, i) => (
              <button
                type="button"
                className={dataset === i ? "primary" : "secondary"}
                key={i}
                aria-pressed={dataset === i}
                onClick={() => setDataset(i)}
              >
                {name}
              </button>
            ),
          )}
        </div>
        <div className="max-w-2xl">
          {dataset === 0 && (
            <section className="min-w-0">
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
                  [
                    t("菜單與星期迴歸", "Menu + weekday ridge"),
                    fi.primary.model,
                  ],
                ]}
              />
              <div className="soft my-3">
                <label>
                  {t("重播測試日", "Replay a test day")}
                  <select
                    value={index}
                    onChange={(e) => choose(+e.target.value)}
                  >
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
          )}
          {dataset === 1 && (
            <section className="min-w-0">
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
          )}
          {dataset === 2 && (
            <section className="min-w-0">
              <small>
                {t("台灣 · 新竹縣", "Taiwan · Hsinchu County")} · 2018
              </small>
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
                  <li
                    className="row py-2 border-t border-[var(--line)]"
                    key={name}
                  >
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
          )}
        </div>
      </details>
    </div>
  );
}
