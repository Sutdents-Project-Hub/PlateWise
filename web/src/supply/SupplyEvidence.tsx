import { num, type T } from "../ui";
import evidence from "./evidence.json";
export function SupplyEvidence({ t }: { t: T }) {
  const names = {
    mean: t("近 20 餐", "Last 20"),
    meanBuffered: t("近 20 餐＋緩衝", "Last 20 + buffer"),
    weekday: t("同星期", "Same weekday"),
    weekdayBuffered: t("同星期＋緩衝", "Same weekday + buffer"),
  };
  return (
    <section className="card">
      <h2>
        {t(
          "備餐模擬：每人一份",
          "Preparation simulation · One portion per diner",
        )}
      </h2>
      <p>
        {t(
          "以到餐人數或餐盤數估計需求。缺餐代價為剩餘的四倍。兩地增加緩衝都降低加權損失，卻增加剩餘。同星期平均表現更差。地點未確認，無法測試天氣。",
          "Demand follows diner or plate counts. A missing portion costs four leftovers. Buffers lowered weighted loss but raised surplus in both countries. Weekday means performed worse. Locations were unconfirmed, so weather was untested.",
        )}
      </p>
      <p>
        {t(
          "每供餐日平均份數，非實測剩食。分位損失越低越好，區間目標涵蓋率 80%。",
          "Mean portions per site-day, simulated surplus only. Lower quantile loss is better. Target coverage is 80%.",
        )}
      </p>
      {[evidence.finland, evidence.sweden].map((study, i) => (
        <details key={i} className="mt-4">
          <summary>
            {i ? t("瑞典", "Sweden") : t("芬蘭", "Finland")} · {num(study.n)}{" "}
            {t("供餐日", "site-days")}
          </summary>
          <p>
            {study.start} – {study.end}
          </p>
          {Object.entries(study.scores).map(([k, v]) => (
            <div className="my-3" key={k}>
              <b>{names[k as keyof typeof names]}</b>
              <p>
                {t("分位損失", "Pinball loss")} {num(v.pinball, 2)} ·{" "}
                {t("涵蓋率", "Coverage")} {num(v.coverage, 2)}% ·{" "}
                {t("剩餘", "Surplus")} {num(v.waste, 2)} ·{" "}
                {t("缺口", "Shortfall")} {num(v.short, 2)}
              </p>
            </div>
          ))}
        </details>
      ))}
      <p>
        <a className="underline" href="https://doi.org/10.5281/zenodo.20825233">
          Kuusisto, Latva & Wilén · CC BY 4.0
        </a>{" "}
        ·{" "}
        <a className="underline" href="https://doi.org/10.17632/4zr5dwnbbv.2">
          Malefors · CC BY-NC 3.0
        </a>
      </p>
    </section>
  );
}
