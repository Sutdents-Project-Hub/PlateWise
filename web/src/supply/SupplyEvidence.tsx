import { num, type T } from "../ui";
import evidence from "./evidence.json";

const { frontier, rolling, ratios, n, sites } = evidence.sweden;
const x = (short: number) => 30 + short * 30;
const y = (left: number) => 174 - left * 3.5;

export function SupplyEvidence({ t }: { t: T }) {
  const names = {
    daily: t("逐站調整", "Daily site %"),
    rolling: t("滾動緩衝", "Rolling"),
    ridge: t("嶺迴歸＋緩衝", "Ridge + buffer"),
  };
  const curves = [
    { key: "daily", color: "#81451d", dash: "5 3", symbol: "■" },
    { key: "rolling", color: "#15543f", dash: undefined, symbol: "●" },
    { key: "ridge", color: "#414788", dash: "2 2", symbol: "▲" },
  ] as const;
  const difference = num(-rolling.delta, 2);
  const shortage = num(evidence.sweden.scores.meanBuffered.short, 2);
  const interval = [...rolling.ci]
    .reverse()
    .map((v) => num(-v, 2))
    .join(t(" 至 ", " to "));
  return (
    <section className="card">
      <h2>{t("瑞典備餐模擬", "Swedish preparation simulation")}</h2>
      <p className="mt-2">
        {t(
          `每站每日平均缺 ${shortage} 份時，4:1 滾動緩衝比各站每日依歷史重選比例少剩 ${difference} 份（95% 區間 ${interval}）。`,
          `At ${shortage} portions short per site-day, the 4:1 rolling buffer left ${difference} fewer portions than a percentage updated daily at each site (95% interval ${interval}).`,
        )}
      </p>
      <figure className="max-w-lg mx-auto my-4">
        <div className="flex gap-x-4 gap-y-1 flex-wrap text-sm font-bold">
          {curves.map((c) => (
            <span key={c.key} style={{ color: c.color }}>
              {c.symbol} {names[c.key]}
            </span>
          ))}
        </div>
        <svg
          viewBox="0 0 284 216"
          className="mt-2"
          style={{ width: "100%", height: "auto" }}
          role="img"
          aria-label={t(
            "供餐日平均缺口與剩餘量，越靠左下越好",
            "Mean shortfall and surplus per site-day. Lower left is better.",
          )}
          fontSize="12"
          fill="currentColor"
        >
          <text x="4" y="14">
            {t("剩餘（份）", "Surplus (portions)")}
          </text>
          {[0, 10, 20, 30, 40].map((v) => (
            <g key={v}>
              <line x1="30" x2="270" y1={y(v)} y2={y(v)} stroke="#d3ded6" />
              <text x="23" y={y(v) + 4} textAnchor="end">
                {v}
              </text>
            </g>
          ))}
          {[0, 2, 4, 6, 8].map((v) => (
            <text key={v} x={x(v)} y="190" textAnchor="middle">
              {v}
            </text>
          ))}
          <text textAnchor="middle" x="150" y="210">
            {t("缺口（份）", "Shortfall (portions)")}
          </text>
          {curves.map((c) => (
            <g key={c.key} fill={c.color}>
              <polyline
                fill="none"
                stroke={c.color}
                strokeDasharray={c.dash}
                strokeWidth="2"
                points={(c.key === "daily"
                  ? evidence.sweden.dailyLine
                  : frontier[c.key]
                )
                  .map(([w, s]) => x(s) + "," + y(w))
                  .join(" ")}
              />
              {frontier[c.key].map(([w, s], i) => (
                <g key={i} transform={`translate(${x(s)} ${y(w)})`}>
                  {c.key === "daily" ? (
                    <rect x="-3.5" y="-3.5" width="7" height="7" />
                  ) : c.key === "ridge" ? (
                    <path d="M0 -5L4 3H-4Z" />
                  ) : (
                    <circle r="4" />
                  )}
                </g>
              ))}
            </g>
          ))}
        </svg>
        <figcaption className="text-sm">
          {t(
            "由右至左為缺餐與剩餘成本比",
            "Shortage cost relative to surplus, right to left",
          )}{" "}
          · {ratios.map((r) => r + ":1").join(" / ")}
        </figcaption>
        <div className="sr-only">
          {curves.map((c) => (
            <p key={c.key}>
              {names[c.key]} · {t("剩餘、缺口", "Surplus, shortfall")}{" "}
              {frontier[c.key]
                .map(
                  ([w, s], i) => `${ratios[i]}:1 (${num(w, 2)}, ${num(s, 2)})`,
                )
                .join(" · ")}
            </p>
          ))}
        </div>
      </figure>
      <p className="text-sm">
        {t(
          `瑞典 ${sites} 站共 ${num(n)} 個供餐日，以餐盤數估算需求，逐站比較為事後分析，用內插法對齊缺口。未實測減廢或天氣影響。芬蘭僅 20 日，樣本太小。`,
          `Sweden, ${num(n)} site-days at ${sites} sites. Plate counts proxy demand. This post hoc comparison matches shortfalls by interpolation. Waste reduction and weather effects were not measured. Finland's 20 days are too few for inference.`,
        )}{" "}
        <a className="underline" href="https://doi.org/10.17632/4zr5dwnbbv.2">
          Malefors · CC BY-NC 3.0
        </a>
      </p>
    </section>
  );
}
