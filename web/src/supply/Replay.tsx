import { useState } from "react";
import { weight, type View } from "../ui";
import { replay } from "./backtest";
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
  return (
    <details className="mt-4" onToggle={(e) => set(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold">
        {simulated
          ? t("展示資料模擬", "Demo data simulation")
          : t("歷史模擬", "Historical simulation")}
      </summary>
      <p>
        {t(
          "最近 30 餐中可評估的日期。假設菜單與活動已知，以前五餐平均人數估計，不用當天天氣。排除缺餐，以實際領取量模擬需求。",
          "Eligible dates in the last 30 servings. Assumes known menu and event, prior five servings’ mean attendance and no weather. Uses food taken as demand, excluding shortage days.",
        )}
      </p>
      <p>
        {t(
          "較差表示剩餘量加上加權缺口較高。",
          "Worse means more surplus plus weighted shortfall.",
        )}
      </p>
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
