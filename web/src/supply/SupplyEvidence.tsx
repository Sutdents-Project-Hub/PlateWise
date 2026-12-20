import { num, type T } from "../ui";
import evidence from "./evidence.json";

const {
  frontier,
  localVsLast,
  localVsBufferedLast,
  ratios,
  n,
  sites,
  scores,
  dailyLastLine,
} = evidence.sweden.attendance.all;
const x = (short: number) => 30 + short * 30;
const y = (left: number) => 174 - left * 3.5;

export function SupplyEvidence({ t }: { t: T }) {
  const names = {
    dailyLast: t("上一餐加比例", "Last count + %"),
    rolling: t("近 20 餐", "Last 20"),
    local: t("本機預估（App）", "Local estimate (app)"),
    ridge: t("研究用嶺迴歸", "Research ridge"),
  };
  const curves = [
    { key: "dailyLast", color: "#81451d", dash: "5 3", symbol: "■" },
    { key: "rolling", color: "#526477", dash: "6 2 1 2", symbol: "◆" },
    { key: "ridge", color: "#414788", dash: "2 2", symbol: "▲" },
    { key: "local", color: "#15543f", dash: undefined, symbol: "●" },
  ] as const;
  const difference = num(-localVsLast.delta, 1);
  const shortage = num(scores.local.short, 2);
  const interval = ({ ci }: { ci: number[] }) =>
    [...ci]
      .reverse()
      .map((v) => num(-v, 1))
      .join(t(" 至 ", " to "));
  const medians = [localVsLast, localVsBufferedLast].map((c) =>
    num(-c.sites.median, 1),
  );
  return (
    <section className="card">
      <h2>{t("瑞典備餐模擬", "Swedish preparation simulation")}</h2>
      <p className="mt-2">
        {t(
          `同樣平均缺 ${shortage} 份時，App 的人數預估加緩衝，比「上一餐人數加每日調整的比例」少剩 ${difference} 份（95% 區間 ${interval(localVsLast)}）。若上一餐人數也加同樣的緩衝，少剩 ${num(-localVsBufferedLast.delta, 1)} 份（${interval(localVsBufferedLast)}）。`,
          `At the same ${shortage} portions short per site-day, the app’s attendance estimate and buffer left ${difference} fewer portions than the last count plus a percentage retuned daily (95% interval ${interval(localVsLast)}). Against the last count with the same buffer it left ${num(-localVsBufferedLast.delta, 1)} fewer (${interval(localVsBufferedLast)}).`,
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
                strokeWidth={c.key === "local" ? 2.8 : 1.5}
                points={(c.key === "dailyLast"
                  ? dailyLastLine
                  : frontier[c.key]
                )
                  .map(([w, s]) => x(s) + "," + y(w))
                  .join(" ")}
              />
              {frontier[c.key].map(([w, s], i) => (
                <g key={i} transform={`translate(${x(s)} ${y(w)})`}>
                  {c.key === "dailyLast" ? (
                    <rect x="-3.5" y="-3.5" width="7" height="7" />
                  ) : c.key === "rolling" ? (
                    <path d="M0 -4L4 0L0 4L-4 0Z" />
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
          `瑞典 ${sites} 站共 ${num(n)} 個供餐日，以餐盤數估算需求，假設每人取用量相同。事後分析，以內插法對齊缺口。多數餐廳差距較小，兩種比較的中位數為 ${medians.join(" 和 ")} 份。未實測減廢。`,
          `Sweden, ${num(n)} site-days at ${sites} sites. Plate counts proxy demand, with equal portions per diner. Post hoc comparisons at interpolated shortfalls. Most sites gained less, with medians of ${medians.join(" and ")} portions. Waste reduction was not measured.`,
        )}{" "}
        <a className="underline" href="https://doi.org/10.17632/4zr5dwnbbv.2">
          Malefors · CC BY-NC 3.0
        </a>
      </p>
    </section>
  );
}
