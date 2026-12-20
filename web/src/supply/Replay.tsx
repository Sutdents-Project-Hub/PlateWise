import { useState } from "react";
import { weight, type View } from "../ui";
import { replay, summarize } from "./backtest";
export function Replay({
  t,
  data,
  simulated,
  dish,
  ratio,
  batch,
}: Pick<View, "data" | "t" | "simulated"> & {
  dish: string;
  ratio: number;
  batch: number;
}) {
  const [open, set] = useState(false);
  const rows = open ? replay(data.meals, dish, ratio, batch) : [];
  const total = summarize(rows, ratio);
  return (
    <details className="mt-4" onToggle={(e) => set(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold min-h-10 py-2">
        {simulated
          ? t("展示資料模擬", "Demo data simulation")
          : t("歷史模擬", "Historical simulation")}
      </summary>
      <p>
        {t(
          "最近 30 餐中可評估的日期。以同一餐實到人數、菜單與活動模擬，不用當天天氣。排除缺餐，以實際領取量模擬需求。",
          "Eligible dates in the last 30 servings. Replay uses the same actual attendance, menu and event as the logged lunch, without weather. Uses food taken as demand, excluding shortage days.",
        )}
      </p>
      <p>
        {t(
          "較差表示剩餘量加上加權缺口較高。",
          "Worse means more surplus plus weighted shortfall.",
        )}
      </p>
      {rows.length > 0 && (
        <div className="soft my-2">
          <b>
            {t("總計", "Totals")} · {rows.length} {t("餐", "meals")} ·{" "}
            {total.worse} {t("餐較差", "worse")}
          </b>
          <p>
            {t("紀錄備餐", "Logged prep")} {weight(total.prepared)} ·{" "}
            {t("剩餘", "left")} {weight(total.logged)}
          </p>
          <p>
            {t("模擬備餐", "Simulated prep")} {weight(total.prepare)} ·{" "}
            {t("剩餘", "left")} {weight(total.left)} · {t("缺口", "short")}{" "}
            {weight(total.missing)}
          </p>
          <p>
            {t("加權損失（紀錄 → 模擬）", "Weighted loss (logged → simulated)")}{" "}
            {weight(total.logged)} → {weight(total.loss)}
          </p>
        </div>
      )}
      {!rows.length && (
        <p>{t("尚無可比較紀錄。", "No eligible comparisons yet.")}</p>
      )}
      <div
        className="max-h-72 overflow-y-auto"
        tabIndex={0}
        role="region"
        aria-label={t("逐餐比較", "Lunch comparisons")}
      >
        {rows.map((r) => (
          <div className="my-3" key={r.date}>
            <b>
              {r.date} {r.worse && t("較差", "Worse")}
            </b>
            <p>
              {t("紀錄備餐", "Logged prep")} {weight(r.prepared)} ·{" "}
              {t("剩餘", "left")} {weight(r.unserved)}
            </p>
            <p>
              {t("模擬備餐", "Simulated prep")} {weight(r.prepare)} ·{" "}
              {t("剩餘", "left")} {weight(r.left)} · {t("缺口", "short")}{" "}
              {weight(r.missing)}
            </p>
          </div>
        ))}
      </div>
    </details>
  );
}
