import { useState } from "react";
import { compare, key, totals, type Meal } from "./core";
import { local, num, type T } from "./ui";

export function Trial({ meals, t }: { meals: Meal[]; t: T }) {
  const [action, select] = useState("");
  const list = Array.from(
    new Map(
      meals.filter((m) => m.action).map((m) => [key(m.action), m.action]),
    ).values(),
  );
  const current = list.includes(action) ? action : list[0];
  const { before, after, skipped } = compare(meals, current ?? "");
  const a = totals(before),
    b = totals(after);
  return (
    <section className="card">
      <h2>{t("試行前後比較", "Intervention comparison")}</h2>
      {!current ? (
        <p className="mt-2">
          {t(
            "記錄午餐時填寫「試行措施」，就能與過去相同菜單、相同活動條件的午餐比較。",
            "Add an intervention to a lunch to compare it with earlier lunches with the same menu and event status.",
          )}
        </p>
      ) : (
        <>
          <div className="grid md:grid-cols-2 gap-5 mt-4 items-start">
            <div>
              <label>
                {t("試行措施（全部餐次）", "Intervention (all lunches)")}
                <select
                  value={current}
                  onChange={(e) => select(e.target.value)}
                >
                  {list.map((x) => (
                    <option key={x} value={x}>
                      {local(x, t)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="mt-3">
                {t(
                  "每一餐配對試行前最近一次相同菜單、相同活動條件且未標示措施的午餐。對照餐不重複使用。",
                  "Each trial lunch is matched once to a pre-trial lunch with the same menu, event status and no recorded intervention.",
                )}
              </p>
              <p>
                {t("已配對", "Matched")} {after.length} ·{" "}
                {t("未配對", "Unmatched")} {skipped}
              </p>
              {before.length > 0 && (
                <details className="mt-2">
                  <summary>{t("檢視配對日期", "Matched dates")}</summary>
                  {before.map((m, i) => (
                    <p key={m.id}>
                      {m.date} → {after[i].date}
                    </p>
                  ))}
                </details>
              )}
            </div>
            {!before.length ? (
              <div className="hint">
                {t(
                  "尚無可比較的對照餐，不推算差異。",
                  "No eligible baseline. No difference calculated.",
                )}
              </div>
            ) : (
              <div>
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr>
                      <th></th>
                      <th>{t("試行前", "Before")}</th>
                      <th>{t("試行中", "Trial")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      [t("用餐人次", "Diners"), a.people, b.people],
                      [
                        t("未供應 g/人", "Unserved g/diner"),
                        a.unserved / a.people,
                        b.unserved / b.people,
                      ],
                      [
                        t("餐盤剩食 g/人", "Plate g/diner"),
                        a.plate / a.people,
                        b.plate / b.people,
                      ],
                      [t("總剩食 g/人", "Waste g/diner"), a.per, b.per],
                      [t("缺餐次數", "Shortages"), a.short, b.short],
                    ].map(([name, x, y]) => (
                      <tr className="border-b border-stone-100" key={name}>
                        <th className="text-left font-medium py-2">{name}</th>
                        <td>{num(Number(x))}</td>
                        <td>{num(Number(y))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3">
                  {t("人均差異", "Difference per diner")}{" "}
                  {b.per > a.per ? "+" : ""}
                  {num(b.per - a.per)} g ·{" "}
                  {t("觀察結果無法證明因果。", "Observational only.")}
                </p>
                {b.short > 0 && (
                  <p className="error">
                    {t(
                      "試行期間出現缺餐，請先檢查供應量。",
                      "Shortage during trial. Review supply.",
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
