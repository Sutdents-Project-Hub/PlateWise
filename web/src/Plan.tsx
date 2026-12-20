import { useState } from "react";
import { CircleAlert, CalendarCheck2 } from "lucide-react";
import { day, key, totals } from "./core";
import { Weather, type Fields } from "./supply/Weather";
import { Replay } from "./supply/Replay";
import { forecast, inputs } from "./forecast";
import { Empty, local, num, weight, type View } from "./ui";
export function Plan({ t, data, add, save, simulated }: View) {
  const [failure, fail] = useState(false);
  const [people, n] = useState(data.meals[0]?.people ?? 0),
    [event, set] = useState(false),
    [date, pick] = useState(day(1));
  const [menu, choose] = useState(
    data.meals[0]?.dishes.map((d) => key(d.name)) ?? [],
  );
  const [ratio, setRatio] = useState(4),
    [batch, setBatch] = useState(500);
  const [fields, change] = useState<Fields>({ high: "", rain: "" });
  const high = +fields.high,
    rain = +fields.rain;
  const weather =
    fields.high &&
    fields.rain &&
    high >= -60 &&
    high <= 60 &&
    rain >= 0 &&
    rain <= 2000
      ? { high, rain }
      : null;
  const labels = {
    event: t("活動日", "event status"),
    attendance: t("人數", "attendance"),
    weekday: t("星期", "weekday"),
    menu: t("搭配菜色", "menu"),
    high: t("氣溫", "temperature"),
    rain: t("雨量", "rain"),
  };
  if (!data.meals.length) return <Empty t={t} add={add} />;
  const dishes = Array.from(
    new Map(
      data.meals.flatMap((m) => m.dishes.map((d) => [key(d.name), d.name])),
    ),
  );
  const valid =
    people >= 1 &&
    people <= 50000 &&
    Number.isInteger(people) &&
    date >= day() &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    (!!weather || (!fields.high && !fields.rain));
  return (
    <>
      <section className="card">
        <div className="row mb-4">
          <h2>{t("安排下一餐", "Plan a lunch")}</h2>
          <CalendarCheck2 />
        </div>
        <div className="grid sm:grid-cols-3 gap-4 items-end">
          <label>
            {t("供餐日期", "Service date")}
            <input
              type="date"
              min={day()}
              value={date}
              onChange={(e) => {
                pick(e.target.value);
                change({ high: "", rain: "" });
              }}
            />
          </label>
          <label>
            {t("預計用餐人數", "Expected diners")}
            <input
              type="number"
              min={1}
              max={50000}
              value={people || ""}
              onChange={(e) => n(+e.target.value)}
            />
          </label>
          <label className="check py-3">
            <input
              type="checkbox"
              checked={event}
              onChange={(e) => set(e.target.checked)}
            />
            {t("校園活動日", "School event")}
          </label>
        </div>
        <div className="flex gap-2 flex-wrap mt-5">
          {dishes.map(([k, label]) => (
            <button
              key={k}
              className="secondary"
              aria-pressed={menu.includes(k)}
              onClick={() =>
                choose(
                  menu.includes(k) ? menu.filter((i) => i !== k) : [...menu, k],
                )
              }
            >
              {local(label, t)}
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mt-4 items-end">
          <label>
            {t("缺餐與剩餘的相對成本", "Cost of running short")}
            <select value={ratio} onChange={(e) => setRatio(+e.target.value)}>
              {[1, 2, 4, 9].map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("每批重量（向上取整）", "Batch size (round up)")}
            <select value={batch} onChange={(e) => setBatch(+e.target.value)}>
              {[50, 100, 250, 500, 1000].map((b) => (
                <option key={b} value={b}>
                  {weight(b)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2">
          {t(
            `缺餐的代價是同重量剩餘的 ${ratio} 倍。`,
            `Running short costs ${ratio} times as much as the same weight left over.`,
          )}
        </p>
        <Weather key={date} date={date} t={t} fields={fields} change={change} />
      </section>
      <div className="hint">
        <CircleAlert />
        {t(
          "風險與區間假設預計人數正確。請由供餐人員確認備餐量並保留餘裕。",
          "Risk and ranges assume accurate attendance. Staff must review quantities and allow a buffer.",
        )}
      </div>
      {!valid || !menu.length ? (
        <p className="error">
          {t(
            "請確認菜色、日期與人數。天氣請留白或填入 −60 至 60 °C 和 0 至 2000 mm。",
            "Check dishes, date and diners. Leave weather blank or enter both −60 to 60 °C and 0 to 2000 mm.",
          )}
        </p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4 items-start">
          {dishes
            .filter(([k]) => menu.includes(k))
            .map(([k, label]) => {
              const {
                result: r,
                n,
                short,
                support,
              } = forecast(data.meals, k, {
                people,
                event,
                date,
                weather,
                menu,
                ratio,
                batch,
              });
              const q = r?.decision;
              const recorded = data.predictions.find(
                (p) => p.date === date && key(p.dish) === k,
              );
              return (
                <section className="card" key={k}>
                  <div className="row">
                    <h2>{local(label, t)}</h2>
                  </div>
                  {support?.outside && (
                    <p className="error">
                      {t(
                        `超出過往用餐人數（${support.min} 至 ${support.max} 人）。`,
                        `Outside historical attendance (${support.min} to ${support.max} diners).`,
                      )}
                    </p>
                  )}
                  {support?.stale && (
                    <p className="error">
                      {t(
                        "資料過舊，最近可用日期",
                        "Stale history. Last usable date",
                      )}{" "}
                      · {support.latest}
                    </p>
                  )}
                  {r ? (
                    <>
                      {q && (
                        <>
                          <p className="mt-4">
                            {t("建議備餐", "Suggested preparation")}
                          </p>
                          <div className="text-3xl font-extrabold mb-3">
                            {weight(q.prepare)}
                          </div>
                          <div className="pair">
                            {t(
                              "過往平均（依人數調整）",
                              "Usual prep, scaled to diners",
                            )}
                            <b>{weight(Math.round(r.usual))}</b>
                          </div>
                          <div className="pair flex-wrap">
                            {t("估計缺餐風險", "Estimated shortage risk")}
                            <b>
                              {n < 23
                                ? t("樣本不足", "Too few samples")
                                : q.raised
                                  ? t(
                                      "缺餐紀錄影響，需確認",
                                      "Check shortage history",
                                    )
                                  : num(100 * q.risk) + "%"}
                            </b>
                          </div>
                          <p className="mt-3">
                            {q.raised
                              ? t(
                                  `因 ${r.floorDate} 缺餐而提高備餐量。`,
                                  `Raised after a shortage on ${r.floorDate}.`,
                                )
                              : r.selected
                                ? t(
                                    `依過往誤差暫採「${labels[r.selected]}」估算。`,
                                    `Using ${labels[r.selected]} reduced past errors.`,
                                  )
                                : t(
                                    "依過往每人平均領取量和預計人數估算。",
                                    "Based on average take per diner and expected attendance.",
                                  )}
                          </p>
                          {r.capped && (
                            <p className="error">
                              {t(
                                `${r.floorDate} 缺餐紀錄的影響已受限，請核對人數與重量。`,
                                `Shortage floor capped for ${r.floorDate}. Check diners and weight.`,
                              )}
                            </p>
                          )}
                        </>
                      )}
                      {!q && (
                        <p>
                          {t(
                            "需 8 餐未缺餐紀錄才能估計區間與備餐量。",
                            "Need 8 shortage-free meals for a range and recommendation.",
                          )}
                        </p>
                      )}
                      <details className="mt-3">
                        <summary className="min-h-10 py-2 cursor-pointer">
                          {t("查看與儲存預測", "View forecast and save")}
                        </summary>
                        <p>
                          {n} {t("餐可用", "usable meals")}
                        </p>
                        {q && (
                          <div className="pair">
                            {t("預估剩餘", "Expected surplus")}
                            <b>{weight(Math.round(q.surplus))}</b>
                          </div>
                        )}
                        <div className="pair">
                          {t("預測領取量", "Expected take")}
                          <b>{weight(r.estimate)}</b>
                        </div>
                        {q && (
                          <p>
                            {t(
                              "約 80% 領取量區間（假設人數正確）",
                              "Approx. 80% take range assuming accurate attendance",
                            )}{" "}
                            · {weight(q.lower)} – {weight(q.upper)}
                          </p>
                        )}
                        <p className="mt-3">
                          {r.selected
                            ? t("暫採嶺迴歸", "Provisional ridge input") +
                              " · " +
                              labels[r.selected]
                            : t(
                                "人均值（規則式）",
                                "Per-diner mean (rule-based)",
                              )}
                        </p>
                        <p>
                          {t("未使用", "Ignored")} ·{" "}
                          {inputs
                            .filter((i) => i !== r.selected)
                            .map((i) => labels[i])
                            .join(t("、", ", "))}
                        </p>
                        {recorded ? (
                          <p className="mt-3">
                            {t("已保存首次預測", "First estimate saved")} ·{" "}
                            {weight(recorded.expected)}
                          </p>
                        ) : (
                          !data.meals.some((m) => m.date === date) && (
                            <button
                              className="secondary mt-4"
                              onClick={() =>
                                fail(
                                  !save({
                                    ...data,
                                    predictions: [
                                      {
                                        date,
                                        created: day(),
                                        people,
                                        event,
                                        dish: label,
                                        expected: Math.round(r.estimate),
                                        model: r.useModel,
                                        ...(q
                                          ? {
                                              prepare: q.prepare,
                                              lower: q.lower,
                                              upper: q.upper,
                                            }
                                          : {}),
                                      },
                                      ...data.predictions,
                                    ],
                                  }),
                                )
                              }
                            >
                              {t("保存首次預測", "Save first estimate")}
                            </button>
                          )
                        )}
                        {short > 0 && (
                          <p>
                            {t(
                              "缺餐日排除於校準外，風險可能低估。只參考同類活動的缺餐下限。",
                              "Risk excludes shortages and may be low. Only matching event conditions can raise the floor.",
                            )}{" "}
                            × {short}
                          </p>
                        )}
                      </details>
                      <Replay
                        {...{ data, simulated, t, ratio, batch, dish: k }}
                      />{" "}
                      {r.unseen && (
                        <p className="error">
                          {t(
                            "沒有同類活動條件的紀錄，請謹慎評估。",
                            "No comparable event condition. Review carefully.",
                          )}
                        </p>
                      )}
                    </>
                  ) : support?.blocked ? (
                    <p>
                      {t(
                        "超出可估範圍，請核對人數或補充近期紀錄。",
                        "Estimate withheld. Check attendance or add recent records.",
                      )}
                    </p>
                  ) : (
                    <p className="my-4">
                      {t(
                        "資料不足，至少需要 3 次未缺餐的同菜紀錄。",
                        "Need 3 previous lunches with this dish and no shortage.",
                      )}
                    </p>
                  )}
                </section>
              );
            })}
        </div>
      )}
      {failure && <p className="error">{t("無法保存預測", "Save failed")}</p>}
      {data.predictions.length > 0 && (
        <section className="card">
          <h2>{t("預測追蹤", "Estimate history")}</h2>
          <p>
            {t(
              "每道菜每天只保存首次預測。記錄同日午餐後會比對實際領取量，缺餐時不計誤差。",
              "First estimate per date and dish. Log lunch to compare with actual servings. Shortages are excluded.",
            )}
          </p>
          {data.predictions.map((p) => {
            const m = data.meals.find((m) => m.date === p.date);
            const d = m?.dishes.find((d) => key(d.name) === key(p.dish));
            const actual = d ? d.prepared - d.unserved : null;
            return (
              <div className="pair flex-wrap" key={p.date + p.dish}>
                <div>
                  <b>
                    {p.date} · {local(p.dish, t)}
                  </b>
                  <p>
                    {p.people} {t("人", "diners")} ·{" "}
                    {p.event ? t("活動日", "Event") : t("一般日", "Regular")} ·{" "}
                    {p.model ? t("嶺迴歸", "Ridge") : t("平均法", "Mean")} ·{" "}
                    {t("預測", "Forecast")} {weight(p.expected)}
                    {p.prepare !== undefined && (
                      <>
                        {" "}
                        · {t("建議", "Suggested")} {weight(p.prepare)}
                      </>
                    )}
                  </p>
                  <p>
                    {p.lower === undefined || p.upper === undefined ? (
                      t("當時未保存區間", "No range saved at the time")
                    ) : (
                      <>
                        {" "}
                        {weight(p.lower)} – {weight(p.upper)}{" "}
                        {actual !== null &&
                          !m?.short &&
                          (actual >= p.lower && actual <= p.upper
                            ? t("區間內", "In range")
                            : t("區間外", "Outside range"))}
                      </>
                    )}
                  </p>
                </div>
                <div>
                  {!m ? (
                    t("等待午餐紀錄", "Awaiting lunch")
                  ) : actual === null ? (
                    t("菜單沒有這道菜", "Dish not served")
                  ) : m.short ? (
                    <>
                      {t(
                        "實際領取（缺餐，不評分）",
                        "Taken (shortage, unscored)",
                      )}{" "}
                      {weight(actual)}
                    </>
                  ) : (
                    <>
                      {t("實際", "Actual")} {weight(actual)} ·{" "}
                      {t("誤差", "Error")}{" "}
                      {weight(Math.abs(p.expected - actual))}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
      <section className="card">
        <h2>{t("這些數字怎麼來？", "How it works")}</h2>
        <p className="mt-2">
          {t(
            "以備餐量減未供應量，再除以人數。最近 60 餐中，至少測試 10 次、勝率達 65% 且誤差降低超過 15% 才採用單一特徵。依缺餐代價選擇誤差分位數，向上取整。缺餐下限最多為可用紀錄最高人均領取量的 1.25 倍。少於 20 筆誤差不顯示風險百分比。",
            "Divide prepared minus unserved by diners. In the last 60 servings, an input needs 10 trials, at least 65% wins and over 15% less error. Shortage cost sets the error quantile. Round up to a batch. The shortage floor is capped at 1.25 times peak usable take per diner. Risk percentages need 20 errors.",
          )}
        </p>
        <p className="mt-2">
          {t("最近 7 餐缺餐次數", "Shortages in the last 7 meals")} ·{" "}
          {num(totals(data.meals.slice(0, 7)).short)}
        </p>
      </section>
    </>
  );
}
