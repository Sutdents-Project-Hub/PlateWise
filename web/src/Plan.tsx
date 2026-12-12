import { useState } from "react";
import { CircleAlert, CalendarCheck2 } from "lucide-react";
import { day, key, totals } from "./core";
import { forecast } from "./forecast";
import { Empty, local, num, weight, type View } from "./ui";
export function Plan({ t, data, add, save }: View) {
  const [failure, fail] = useState(false);
  const [people, n] = useState(data.meals[0]?.people ?? 0),
    [event, set] = useState(false),
    [date, pick] = useState(day(1));
  const [menu, choose] = useState(
    data.meals[0]?.dishes.map((d) => key(d.name)) ?? [],
  );
  if (!data.meals.length) return <Empty t={t} add={add} />;
  const dishes = Array.from(
    new Map(
      data.meals.flatMap((m) => m.dishes.map((d) => [key(d.name), d.name])),
    ),
  );
  const valid =
    people >= 1 && people <= 50000 && Number.isInteger(people) && date >= day();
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
              onChange={(e) => pick(e.target.value)}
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
      </section>
      <div className="hint">
        <CircleAlert />
        {t(
          "估計的是領取量。誤差來自過去餐次，請由供餐人員確認備餐量並保留餘裕。",
          "Estimates food taken. Errors are historical. Staff must review quantities and allow a buffer.",
        )}
      </div>
      {!valid || !menu.length ? (
        <p className="error">
          {t(
            "請選擇菜色、日期和有效人數。",
            "Select dishes, a valid date and diner count.",
          )}
        </p>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {dishes
            .filter(([k]) => menu.includes(k))
            .map(([k, label]) => {
              const {
                result: r,
                n,
                short,
              } = forecast(data.meals, k, { people, event, date });
              const recorded = data.predictions.find(
                (p) => p.date === date && key(p.dish) === k,
              );
              return (
                <section className="card" key={k}>
                  <div className="row">
                    <h2>{local(label, t)}</h2>
                    <span className="tag">
                      {n} {t("餐可用", "meals")}
                    </span>
                  </div>
                  {r ? (
                    <>
                      <div className="text-3xl font-extrabold my-4">
                        {weight(Math.round(r.estimate))}
                      </div>
                      <h3>
                        {r.useModel
                          ? t("嶺迴歸", "Ridge regression")
                          : t("歷史人均值", "Historical mean")}
                      </h3>
                      {r.mae ? (
                        <>
                          <p className="mt-2">
                            {t("依日期回測", "Time-ordered tests")} · {r.trials}{" "}
                            {t(
                              "次，平均絕對誤差",
                              "predictions, mean absolute error",
                            )}
                          </p>
                          <div className="pair">
                            <span>{t("平均法", "Mean")}</span>
                            <b>{weight(r.mae.avg)}</b>
                          </div>
                          <div className="pair">
                            <span>{t("嶺迴歸", "Ridge")}</span>
                            <b>{weight(r.mae.model)}</b>
                          </div>
                        </>
                      ) : (
                        <p>
                          {t(
                            "至少 8 餐才比較模型，目前以人均領取量估算。",
                            "Need 8 meals to compare models. Using average grams taken per diner.",
                          )}
                        </p>
                      )}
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
                      {r.unseen && (
                        <p className="error">
                          {t(
                            "沒有同類活動條件的紀錄，請謹慎評估。",
                            "No comparable event condition. Review carefully.",
                          )}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="my-4">
                      {t(
                        "資料不足，至少需要 3 次未缺餐的同菜紀錄。",
                        "Need 3 previous lunches with this dish and no shortage.",
                      )}
                    </p>
                  )}
                  {short > 0 && (
                    <p className="error">
                      {t(
                        "已排除缺餐紀錄，需求可能低估。",
                        "Shortage records excluded. Demand may be higher.",
                      )}{" "}
                      × {short}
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
                    {weight(p.expected)}
                  </p>
                </div>
                <div>
                  {!m ? (
                    t("等待午餐紀錄", "Awaiting lunch")
                  ) : actual === null ? (
                    t("菜單沒有這道菜", "Dish not served")
                  ) : m.short ? (
                    t("缺餐，不比較", "Shortage excluded")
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
            "用備餐量減去未供應量，再除以實際用餐人數。比較人均值與使用星期、活動及人數的模型。只在模型回測誤差較小且有同類活動資料時才採用。",
            "Divide prepared food minus unserved food by diners. Use weekday, attendance and event features only when ridge beats the mean in historical tests and the event condition has been seen.",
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
