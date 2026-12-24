import "./plan/plan.css";
import { useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CircleAlert,
  Equal,
  UsersRound,
} from "lucide-react";
import { day, key, nextLunch } from "./core";
import { Weather, type Fields } from "./supply/Weather";
import { attendance } from "./supply/attendance";
import { Replay } from "./supply/Replay";
import { forecast, inputs } from "./forecast";
import { Empty, local, niceDate, num, weight, type T, type View } from "./ui";
import { recentPreparation } from "./plan/history";
import { Compare } from "./kinds";
import { Food } from "./pictures";

/** A share of a whole. The number beside it says how much. */
const Meter = ({ part, waiting }: { part: number; waiting?: boolean }) => (
  <i aria-hidden="true" className={waiting ? "meter waiting" : "meter"}>
    {/* 0 of 0 is not a number, so nothing is drawn. */}
    {part > 0 && <i style={{ width: Math.min(100, 100 * part) + "%" }} />}
  </i>
);
/** Where the expected count sits between the low and high estimate. */
const Crowd = ({
  low,
  high,
  people,
  t,
}: {
  low: number;
  high: number;
  people: number;
  t: T;
}) => (
  <div
    className="crowd"
    role="img"
    aria-label={t(
      `預估 ${people} 人，約 ${low} 至 ${high} 人`,
      `${people} diners expected, about ${low} to ${high}`,
    )}
  >
    <span>{low}</span>
    <i>
      <b
        style={{
          left:
            (high > low
              ? Math.min(
                  100,
                  Math.max(0, (100 * (people - low)) / (high - low)),
                )
              : 50) + "%",
        }}
      >
        <UsersRound />
        {people}
      </b>
    </i>
    <span>{high}</span>
  </div>
);

export function Plan({
  t,
  data,
  add,
  save,
  simulated,
  eventDay = false,
}: View & { eventDay?: boolean }) {
  const [failure, fail] = useState(false);
  const [manual, setManual] = useState<number | null>(null),
    [event, set] = useState(eventDay),
    [date, pick] = useState(nextLunch);
  const estimate = useMemo(
    () => attendance(data.meals, { date, event }),
    [data.meals, date, event],
  );
  // An absence count starts from a regular day. Event lunches already reflect
  // who was away, so averaging them in would count those students twice.
  const usual = useMemo(() => {
    const target = { date, event: false };
    const all = attendance(data.meals, target);
    return all.method === "event"
      ? all.people
      : attendance(
          data.meals.filter((m) => !m.event),
          target,
        ).people;
  }, [data.meals, date]);
  const [away, setAway] = useState("");
  const counted = away !== "";
  const people = counted ? usual - Number(away) : (manual ?? estimate.people);
  const automatic = manual === null && !counted;
  const tooMany = counted && usual > 0 && people < 1;
  const reasons = {
    fallback: estimate.people
      ? t(
          "未滿 5 餐，暫用上一餐人數。",
          "Under 5 lunches. Using the last count.",
        )
      : t(
          "尚無較早的完整紀錄，請輸入人數。",
          "No earlier completed lunch. Enter a count.",
        ),
    five: t("依最近 5 餐平均估計。", "Based on the last 5 lunches."),
    twenty: t(
      "依最近最多 20 餐平均估計。",
      "Based on up to 20 recent lunches.",
    ),
    weekday: t("依相同星期幾的午餐估計。", "Based on lunches on this weekday."),
    event: t("依同類午餐估計。", "Based on similar lunches."),
    last: t(
      "過往以上一餐人數估計最準。",
      "The last count had the lowest past error.",
    ),
    blend: t(
      "取上一餐人數與近 5 餐平均的中間值。",
      "Halfway between the last count and the five-lunch mean.",
    ),
  };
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
    Number(away) >= 0 &&
    date >= day() &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    (!!weather || (!fields.high && !fields.rain));
  return (
    <>
      <section className="card">
        <h2 className="mb-3">{t("安排下一餐", "Plan a lunch")}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-3 sm:gap-x-4 gap-y-3 mb-3 items-end">
          <label>
            {t("供餐日期", "Service date")}
            <input
              type="date"
              min={day()}
              value={date}
              onChange={(e) => {
                pick(e.target.value);
                // Weather and absences belong to one day.
                change({ high: "", rain: "" });
                setAway("");
              }}
            />
          </label>
          <label>
            {t("預計用餐人數", "Expected diners")}
            <input
              type="number"
              min={1}
              max={50000}
              value={people > 0 ? people : ""}
              onChange={(e) => {
                setManual(+e.target.value);
                setAway("");
              }}
            />
          </label>
          <label>
            {t("當天不在校人數", "Away that day")}
            <input
              type="number"
              min={0}
              max={Math.max(0, usual - 1)}
              disabled={!usual}
              placeholder={
                usual
                  ? t("例如 20", "e.g. 20")
                  : t("需有平日紀錄", "Needs a regular day")
              }
              value={away}
              onChange={(e) => {
                setAway(e.target.value);
                setManual(null);
              }}
            />
          </label>
          <label className="check eventCheck">
            <input
              type="checkbox"
              checked={event}
              onChange={(e) => set(e.target.checked)}
            />
            {t("校園活動日", "School event")}
          </label>
        </div>
        {simulated && event && (
          <p className="mb-3">
            {t(
              "示範情境：活動日有一班外出，廚房仍照平常人數備餐。",
              "In this demo, one class is away on event days but the kitchen cooks for the usual crowd.",
            )}
          </p>
        )}
        <div className="soft flex flex-wrap gap-2 items-center justify-between">
          <div aria-live="polite" className="grow">
            {automatic && estimate.range && (
              <Crowd
                low={estimate.range.low}
                high={estimate.range.high}
                people={people}
                t={t}
              />
            )}
            <b>
              {automatic
                ? t("自動預估人數", "Estimated attendance")
                : tooMany
                  ? t(
                      `平日約 ${usual} 人，不在校人數最多填 ${usual - 1}`,
                      `Usually ${usual} diners, so enter at most ${usual - 1} away`,
                    )
                  : counted
                    ? t(
                        `平日約 ${usual} 人，扣掉不在校 ${away} 人，約 ${people} 人`,
                        `Usually ${usual}, minus ${away} away, so about ${people} diners`,
                      )
                    : t("手動輸入人數", "Manual attendance")}
            </b>
            <p>
              {automatic
                ? estimate.stale
                  ? t(
                      `上次紀錄是 ${estimate.latest}，請核對人數。`,
                      `The last lunch logged was ${estimate.latest}. Check this count.`,
                    )
                  : reasons[estimate.method]
                : counted
                  ? t(
                      "請依課表填入校外教學、考試或請假的人數。平日人數仍是預估，風險已算入它過去的誤差。",
                      "Count trips, exams and leave from the timetable. The usual count is still an estimate, and the risk includes its past error.",
                    )
                  : t(
                      "風險與區間假設輸入人數正確。",
                      "Risk and ranges assume this count is accurate.",
                    )}
            </p>
          </div>
          {!automatic && estimate.people > 0 && (
            <button
              className="secondary"
              onClick={() => {
                setManual(null);
                setAway("");
              }}
            >
              {t(
                `改用預估 ${estimate.people} 人`,
                `Use estimate (${estimate.people})`,
              )}
            </button>
          )}
        </div>
        <fieldset className="stance">
          <legend>
            {t(
              "同樣重量，缺餐比剩下嚴重幾倍？",
              "Per kg, how much worse is running short?",
            )}
          </legend>
          <div>
            {[1, 2, 4, 9].map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={ratio === r}
                onClick={() => setRatio(r)}
              >
                {r}×
              </button>
            ))}
          </div>
          <p>
            <span>{t("剩得少", "Less left over")}</span>
            <span>{t("不缺餐", "Less likely to run out")}</span>
          </p>
        </fieldset>
        <details className="mt-2">
          <summary className="min-h-11 py-2 cursor-pointer">
            {t("更多設定", "More settings")}
          </summary>
          <div className="tiles mt-4">
            {dishes.map(([k, label]) => (
              <button
                key={k}
                className="secondary tile"
                aria-pressed={menu.includes(k)}
                onClick={() =>
                  choose(
                    menu.includes(k)
                      ? menu.filter((i) => i !== k)
                      : [...menu, k],
                  )
                }
              >
                <Food name={label} />
                <span>{local(label, t)}</span>
              </button>
            ))}
          </div>
          <label className="mt-4">
            {t("每批重量（向上取整）", "Batch size (round up)")}
            <select value={batch} onChange={(e) => setBatch(+e.target.value)}>
              {[50, 100, 250, 500, 1000].map((b) => (
                <option key={b} value={b}>
                  {weight(b)}
                </option>
              ))}
            </select>
          </label>
          <Weather
            key={date}
            date={date}
            t={t}
            fields={fields}
            change={change}
          />
        </details>
      </section>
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
                // A typed count is taken as exact. Usual minus away is not.
                predicted: manual === null ? estimate.predicted : undefined,
                event,
                date,
                weather,
                menu,
                ratio,
                batch,
              });
              const q = r?.decision;
              const history =
                q &&
                recentPreparation(data.meals, k, date, event, q.prepare, batch);
              const recorded = data.predictions.find(
                (p) => p.date === date && key(p.dish) === k,
              );
              return (
                <section className="card" key={k}>
                  <div className="dishHead">
                    <Food name={label} />
                    <div>
                      <h2>{local(label, t)}</h2>
                      {history && (
                        <p
                          className={
                            "verdict" + (history.change < 0 ? " less" : "")
                          }
                        >
                          {history.change === 0 ? (
                            <Equal aria-hidden="true" />
                          ) : history.change < 0 ? (
                            <ArrowDownRight aria-hidden="true" />
                          ) : (
                            <ArrowUpRight aria-hidden="true" />
                          )}
                          {history.change === 0
                            ? t("與過去差不多", "About the same as before")
                            : history.change < 0
                              ? t(
                                  `這次少煮 ${weight(-history.change)}`,
                                  `Cook ${weight(-history.change)} less`,
                                )
                              : t(
                                  `這次多煮 ${weight(history.change)}`,
                                  `Cook ${weight(history.change)} more`,
                                )}
                        </p>
                      )}
                    </div>
                    {q && (
                      <div
                        className="text-right shrink-0"
                        aria-live="polite"
                        aria-atomic="true"
                      >
                        <small>{t("建議備餐", "Prepare")}</small>
                        <div className="display text-3xl text-[var(--ink)]">
                          {weight(q.prepare)}
                        </div>
                      </div>
                    )}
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
                          {history && (
                            <Compare
                              rows={[
                                {
                                  label: t("過去平均", "Usually cooked"),
                                  value: history.prepared,
                                  text: weight(history.prepared),
                                },
                                {
                                  label: t("這次建議", "Suggested"),
                                  value: q.prepare,
                                  text: weight(q.prepare),
                                  tone: "good",
                                },
                              ]}
                            />
                          )}
                          <div className="odds">
                            <div>
                              <small>{t("預估剩餘", "Expected surplus")}</small>
                              <b>{weight(Math.round(q.surplus))}</b>
                              <Meter part={q.surplus / q.prepare} />
                            </div>
                            <div>
                              <small>{t("缺餐風險", "Shortage risk")}</small>
                              {!r.enough ? (
                                <>
                                  <span>
                                    {t(
                                      `再 ${20 - r.alike} 餐同類午餐就能顯示`,
                                      `Shown after ${20 - r.alike} more similar lunches`,
                                    )}
                                  </span>
                                  <Meter part={r.alike / 20} waiting />
                                </>
                              ) : q.raised ? (
                                <span>
                                  {t(
                                    "缺餐紀錄影響，需確認",
                                    "Check shortage history",
                                  )}
                                </span>
                              ) : (
                                <>
                                  <b>{num(100 * q.risk)}%</b>
                                  <Meter part={q.risk} />
                                </>
                              )}
                            </div>
                          </div>
                          {(q.raised || r.selected) && (
                            <p className="mt-3">
                              {q.raised
                                ? t(
                                    `因 ${niceDate(r.floorDate, t)} 缺餐而提高備餐量。`,
                                    `Raised after a shortage on ${niceDate(r.floorDate, t)}.`,
                                  )
                                : r.selected &&
                                  t(
                                    `把「${labels[r.selected]}」算進去，過往預估誤差比較小。`,
                                    `Using ${labels[r.selected]} reduced past errors.`,
                                  )}
                            </p>
                          )}
                          {r.capped && (
                            <p className="error">
                              {t(
                                `${niceDate(r.floorDate, t)} 缺餐紀錄的影響已受限，請核對人數與重量。`,
                                `Shortage floor capped for ${niceDate(r.floorDate, t)}. Check diners and weight.`,
                              )}
                            </p>
                          )}
                        </>
                      )}
                      {!q && (
                        <p>
                          {t(
                            `再記錄 ${5 - r.scored} 餐未缺餐的午餐，就能估計區間與備餐量。`,
                            `Log ${5 - r.scored} more ${r.scored === 4 ? "lunch" : "lunches"} without a shortage to get a range and recommendation.`,
                          )}
                        </p>
                      )}
                      <details className="mt-3">
                        <summary className="min-h-10 py-2 cursor-pointer">
                          {t("查看與儲存預測", "View forecast and save")}
                        </summary>
                        {history && (
                          <p>
                            {t(
                              `最近 ${history.count} 餐${event ? "活動日" : "一般日"}午餐，平均備餐 ${weight(history.prepared)}，未供應 ${weight(history.unserved)}。依過去紀錄比較，實際減量仍需秤重確認。`,
                              `Last ${history.count} ${event ? "event" : "regular"} ${history.count === 1 ? "lunch" : "lunches"}: cooked ${weight(history.prepared)} on average, ${weight(history.unserved)} unserved. Past records only. Weigh leftovers to verify any savings.`,
                            )}
                          </p>
                        )}
                        {q && (
                          <p>
                            {t(
                              "缺餐風險依過往預估誤差計算。",
                              "Shortage risk comes from past forecast errors.",
                            )}
                          </p>
                        )}
                        <p>
                          {n} {t("餐可用", "usable meals")}
                        </p>
                        {q && (
                          <div className="pair">
                            {t(
                              "過往平均（依人數調整）",
                              "Usual prep, scaled to diners",
                            )}
                            <b>{weight(Math.round(r.usual))}</b>
                          </div>
                        )}
                        <div className="pair">
                          {t("預測領取量", "Expected take")}
                          <b>{weight(r.estimate)}</b>
                        </div>
                        {q && (
                          <p>
                            {manual === null
                              ? t(
                                  "約 80% 領取量區間（含人數誤差）",
                                  "Approx. 80% take range including attendance error",
                                )
                              : t(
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
                        <Replay
                          {...{ data, simulated, t, ratio, batch, dish: k }}
                        />
                      </details>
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
      <div className="hint">
        <CircleAlert />
        {automatic
          ? t(
              "備餐緩衝已計入過去人數與取用量的合併誤差，請由供餐人員確認。",
              "Buffers use past errors in attendance and food taken together. Staff decide how much to prepare.",
            )
          : t(
              "請由供餐人員確認備餐量並保留餘裕。",
              "Staff must review quantities and allow a buffer.",
            )}
      </div>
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
                    {niceDate(p.date, t)} · {local(p.dish, t)}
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
                          !m?.pending &&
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
                  ) : m.pending ? (
                    t("等待秤重", "Awaiting weighing")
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
      <details className="card">
        <summary className="min-h-10 py-2 cursor-pointer">
          {t("這些數字怎麼來？", "How it works")}
        </summary>
        <p>
          {t(
            "只用較早的午餐。累積 10 次比較後，選近期人數誤差最小的方法。人數範圍目標涵蓋約 80%。",
            "Only earlier lunches count. After 10 comparisons, use the method with the lowest recent attendance error. The diner range aims to cover 80%.",
          )}
        </p>
        <p className="mt-2">
          {t(
            "用每人領取量乘人數，再按缺餐代價加緩衝並整批進位。缺餐日的菜量只當下限，人數仍會採計。同類午餐（同為活動日或一般日）滿 20 餐後，緩衝只看同類紀錄並顯示風險百分比，建議量可能因此改變。",
            "Multiply take per diner by attendance, add a buffer based on shortage cost and round up to a batch. Food taken on shortage days only sets a floor, while their headcounts still count. After 20 past lunches of the same kind, event or regular, the buffer uses only those and shows a risk percentage. The suggestion can shift at that point.",
          )}
        </p>
      </details>
    </>
  );
}
