import {
  assess,
  controls,
  eventOnly,
  controlGroups,
  type Finding,
} from "./review/findings";
import { useState } from "react";
import {
  compare,
  weighed,
  key,
  totals,
  day,
  freshDish,
  votes,
  type Trial as Plan,
  type Meal,
} from "./core";
import { learn, local, num, weight, type T, type View } from "./ui";

function Legacy({ meals, t }: { meals: Meal[]; t: T }) {
  const [action, select] = useState("");
  const list = Array.from(
    new Map(
      meals.filter((m) => m.action).map((m) => [key(m.action), m.action]),
    ).values(),
  );
  const current = list.includes(action) ? action : list[0];
  const { before, after, skipped } = compare(meals, current ?? "");
  if (!current) return null;
  return (
    <section className="card">
      <label>
        {t("未預先登記的措施", "Unregistered interventions")}
        <select value={current} onChange={(e) => select(e.target.value)}>
          {list.map((x) => (
            <option key={x} value={x}>
              {local(x, t)}
            </option>
          ))}
        </select>
      </label>
      <Comparison {...{ before, after, skipped, t }} />
    </section>
  );
}
function Comparison({
  before,
  after,
  skipped,
  t,
}: {
  before: Meal[];
  after: Meal[];
  skipped: number;
  t: T;
}) {
  const a = totals(before),
    b = totals(after);
  return (
    <div className="grid md:grid-cols-2 gap-5 mt-4 items-start">
      <div>
        <p className="mt-3">
          {t(
            "每一餐配對試行前最近一次相同菜單、相同活動條件且未標示措施的午餐。對照餐不重複使用。",
            "Each trial lunch is matched once to a pre-trial lunch with the same menu, event status and no recorded intervention.",
          )}
        </p>
        <p>
          {t("已配對", "Matched")} {after.length} · {t("未配對", "Unmatched")}{" "}
          {skipped}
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
            {t("人均差異", "Difference per diner")} {b.per > a.per ? "+" : ""}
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
  );
}

learn([["紅燒豆腐", "Braised tofu"]]);
const actions = (t: T) => ({
  event: t(
    "活動日備餐前再確認人數",
    "Recheck attendance before event-day prep",
  ),
  portion: t("提供大小份，可續餐", "Offer two portion sizes with refills"),
  time: t("午餐提早五分鐘開始", "Start lunch five minutes earlier"),
  supply: t("分批烹調，保留備料", "Cook in batches with reserves"),
});
export function trialTitle(plan: Pick<Plan, "action" | "dish">, t: T) {
  const [prefix, code, id] = plan.action.split(":");
  const labels = actions(t);
  if (prefix === "pw" && Object.hasOwn(labels, code))
    return [
      labels[code as keyof typeof labels],
      plan.dish && local(plan.dish, t),
      "#" + id,
    ]
      .filter(Boolean)
      .join(" · ");
  // Older registrations embedded the label in the language used at signup.
  const en = actions((_, english) => english),
    zh = actions((chinese) => chinese);
  for (const name of Object.keys(labels) as (keyof typeof labels)[]) {
    if (
      [en[name], zh[name]].some((label) =>
        plan.action.startsWith(label + " · "),
      )
    ) {
      return [
        labels[name],
        plan.dish && local(plan.dish, t),
        plan.action.match(/#[a-f0-9]+$/)?.[0],
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }
  return local(plan.action, t);
}
export function Proposal({
  items,
  data,
  t,
  save,
  simulated,
  cutoff,
}: View & { items: Finding[]; cutoff: string }) {
  const [index, pick] = useState(0);
  const [failed, error] = useState(false);
  const f = items[index] ?? items[0];
  const dish = f?.dish ? local(f.dish, t) : t("全餐", "Whole lunch");
  const code =
    f?.kind === "event"
      ? "event"
      : f?.cause === "portion"
        ? "portion"
        : f?.kind === "plate"
          ? "time"
          : "supply";
  const action = actions(t)[code];
  const start = day(data.meals.some((m) => m.date === day()) ? 1 : 0);
  const groups = controlGroups(
    controls(data.meals, {
      action: "pw:" + code + ":",
      dish: f?.dish ?? null,
      start,
    }),
  );
  const available = groups.flat().length;
  return (
    <section className="card">
      <div className="row flex-wrap">
        <h2>{t("下次午餐試什麼", "What to try next")}</h2>
        {items.length > 1 && (
          <select
            className="w-auto max-w-full"
            aria-label={t("依估計多餘重量排序", "Ranked by estimated excess")}
            value={items.indexOf(f)}
            onChange={(e) => pick(+e.target.value)}
          >
            {items.map((r, i) => (
              <option key={i} value={i}>
                {i + 1}. {r.dish ? local(r.dish, t) : t("活動日", "Event days")}{" "}
                · {weight(r.excess)}
              </option>
            ))}
          </select>
        )}
      </div>
      {!f ? (
        <p className="mt-2">
          {t(
            "尚無穩定差異。連續兩期各記錄至少五餐相同菜色的餐盤剩食、未供應量及人數，並標記活動日。",
            "No clear pattern yet. In each of two periods, log the same dish at least five times. Weigh both waste streams, count diners and mark events.",
          )}
        </p>
      ) : (
        <>
          <h3 className="mt-2">
            {dish} · {action}
          </h3>
          <p>
            {f.kind === "event"
              ? t("每人未供應量中位數", "Median unserved per diner")
              : f.kind === "plate"
                ? t("每人餐盤剩食中位數", "Median plate waste per diner")
                : t("每人未供應量中位數", "Median unserved per diner")}
          </p>
          <b className="text-sm">
            {num(f.current)} g{" "}
            {f.kind === "event"
              ? t("活動日", "on event days")
              : t("近期", "recently")}{" "}
            {t("對比", "vs")} {num(f.previous)} g{" "}
            {f.kind === "event"
              ? t("一般日", "on regular days")
              : t("前期", "previously")}
          </b>
          <details className="my-2 text-sm">
            <summary>
              {f.strong
                ? t("較強關聯", "Stronger association")
                : t("初步關聯", "Early signal")}{" "}
              · {f.recent.length} / {f.baseline.length} {t("餐", "lunches")}
            </summary>
            <b>
              {t("估計多出", "Estimated excess")} {weight(f.excess)}
            </b>
            {[f.recent, f.baseline].map((rows, i) => (
              <p key={i}>
                {weight(rows.reduce((s, r) => s + r.grams, 0))} ·{" "}
                {rows.map((r) => r.date).join(", ")}
              </p>
            ))}
            <p>
              {t(
                "每週比較最近兩期各七餐，活動日回看 28 餐。以中位數差乘人數估計，上限為實際重量。置換檢定只校正單次檢討的多重比較，重複檢討仍可能誤報。關聯無法證明因果。",
                "We compare two seven-lunch periods weekly, using up to 28 lunches for events. Excess is the median gap times diners, capped at recorded waste. Permutation tests adjust for multiple comparisons within one review. Repeated reviews can raise false alarms. Association does not establish cause.",
              )}
            </p>
          </details>
          <details key={action + dish}>
            <summary className="font-bold text-sm text-[var(--forest)]">
              {t("設定十餐試行目標", "Plan a 10-lunch trial")}
            </summary>
            <form
              className="mt-2"
              onSubmit={(e) => {
                e.preventDefault();
                const target = Number(
                  new FormData(e.currentTarget).get("target"),
                );
                const id = crypto.randomUUID();
                const trial: Plan = {
                  id,
                  action: "pw:" + code + ":" + id.slice(0, 8),
                  cause:
                    f.cause === "portion"
                      ? "portion"
                      : f.kind === "plate"
                        ? "time"
                        : "supply",
                  dish: f.dish,
                  start,
                  created: day(),
                  target,
                  lunches: 10,
                  note: "",
                  closed: null,
                };
                error(!save({ ...data, trials: [trial, ...data.trials] }));
              }}
            >
              <p>
                <b>
                  {t("可用對照餐", "Eligible controls")} · {available}
                </b>{" "}
                {code === "event" && t("僅計活動日。", "Event days only.")}
              </p>
              <p>
                {t(
                  "前 14 餐中，菜單和活動狀態相同且未採取措施的對照餐與試行餐各需至少兩餐。",
                  "Each menu and event group needs at least two untreated controls from the prior 14 lunches and two trial lunches.",
                )}
              </p>
              {groups.length > 0 && (
                <details>
                  <summary>{t("可比較的菜單", "Comparable menus")}</summary>
                  {groups.map((group) => (
                    <p key={group[0].id}>
                      {group.length} ×{" "}
                      {group[0].event
                        ? t("活動日", "Event day")
                        : t("一般日", "Regular day")}{" "}
                      ·{" "}
                      {group[0].dishes.map((d) => local(d.name, t)).join(", ")}
                    </p>
                  ))}
                </details>
              )}
              {available < 2 && (
                <p className="error">
                  {t(
                    "請先累積足夠的對照餐。",
                    "Log more comparable lunches first.",
                  )}
                </p>
              )}
              <p>
                {t(
                  "以同菜單、各餐獨立、14 餐對照、10 餐試行模擬。若實際減少一成，約 27% 的試行能看出差異，減少兩成則約 81%。實際結果可能不同。",
                  "In simulations with 14 controls and 10 independent trial lunches on one menu, we detected a 10% reduction 27% of the time and a 20% reduction 81% of the time. Actual results vary.",
                )}
              </p>
              <label>
                {t(
                  "預期全餐每人剩食減少百分比（1 至 90）",
                  "Expected reduction in whole-lunch waste per diner (1 to 90%)",
                )}
                <input name="target" type="number" required min="1" max="90" />
              </label>
              <p>
                {t("開始日期", "Starts")} {start}
              </p>
              <button disabled={available < 2} className="primary mt-2">
                {t("登記並開始", "Register trial")}
              </button>
              {failed && (
                <p role="alert" className="error">
                  {t("無法儲存試行。", "Could not save trial.")}
                </p>
              )}
            </form>
          </details>
        </>
      )}
      <small className="block mt-3">
        {t("每週檢討截至", "Weekly review through")} {cutoff} ·{" "}
        {simulated
          ? t("模擬紀錄", "Simulated records")
          : t(
              "以自身紀錄進行統計與規則分析",
              "Statistics and rules on your own records",
            )}
      </small>
    </section>
  );
}

export function Trial(props: View) {
  const { data, t, save, add } = props;
  const [selected, select] = useState("");
  const [failed, error] = useState(false);
  const list = data.trials;
  const current =
    list.find((x) => x.id === selected) ??
    list.find((x) => !x.closed) ??
    list[0];
  const registered = new Set(list.map((x) => key(x.action)));
  const legacy = (
    <Legacy
      meals={weighed(data.meals).filter((m) => !registered.has(key(m.action)))}
      t={t}
    />
  );
  if (!current) return legacy;
  const { count, result, unmarked } = assess(data.meals, current);
  const verdict = {
    lower: t("每人剩食比之前少", "Lower than before"),
    higher: t("每人剩食比之前多", "Higher than before"),
    unclear: t("差異不明顯", "No clear difference"),
    shortage: t("缺餐比例增加", "Shortages were more frequent"),
    insufficient: t("可比較餐次不足", "Not enough comparable lunches"),
  };
  const estimate = result?.estimate;
  return (
    <>
      <section key={current.id} className="card reviewTrial">
        <div className="row flex-wrap">
          <h2>
            {t("試行", "Trial")}
            {list.length < 2 && " · " + trialTitle(current, t)}
          </h2>
          <span className="tag">
            {count} / {current.lunches} {t("餐", "lunches")}
          </span>
        </div>
        {list.length > 1 && (
          <select
            aria-label={t("選擇試行", "Choose trial")}
            value={current.id}
            onChange={(e) => select(e.target.value)}
          >
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {trialTitle(x, t)} {x.closed ? t("（已結束）", "(closed)") : ""}
              </option>
            ))}
          </select>
        )}
        {!result && (
          <p>
            {current.start} · {t("目標減量", "Reduction target")}{" "}
            {current.target}%{" "}
            {eventOnly(current) && t("只計活動日", "Event days only")}
          </p>
        )}
        {!result && current.included && (
          <p className="error">
            {t(
              "固定餐次中有資料缺漏或不符合條件，請檢查原始午餐紀錄。",
              "A fixed lunch is missing or no longer eligible. Check the original lunch records.",
            )}
          </p>
        )}
        {!result && !current.closed && !current.included && (
          <>
            <p>
              {t(
                "從開始日算起，只計入已秤重且符合措施與指定菜色的午餐。完成後再比較。",
                "Count weighed lunches from the start date with this intervention and any specified dish. Results appear after the last planned lunch.",
              )}
            </p>
            <button
              className="primary my-3"
              onClick={() =>
                add({
                  id: crypto.randomUUID(),
                  action: current.action,
                  date:
                    data.meals.some((m) => m.date === day()) ||
                    current.start > day()
                      ? ""
                      : day(),
                  people: 0,
                  event: eventOnly(current),
                  short: false,
                  weather: null,
                  pending: false,
                  votes: votes(),
                  dishes: [
                    {
                      ...freshDish(),
                      plate: NaN,
                      unserved: NaN,
                      name: current.dish ?? "",
                    },
                  ],
                })
              }
            >
              {t("記錄這次試行的午餐", "Log a lunch with this trial")}
            </button>
          </>
        )}
        {result && (
          <>
            <div className="flex flex-wrap items-center gap-2 my-1">
              <h3>
                {verdict[result.verdict]} ·{" "}
                {result.reached === null
                  ? t("目標無法評估", "Target unavailable")
                  : result.reached
                    ? t("達標", "Target met")
                    : t("未達標", "Target missed")}
              </h3>
              <span className="tag">{t("觀察結果", "Observational")}</span>
              {props.simulated && (
                <span className="tag">{t("模擬", "Simulated")}</span>
              )}
            </div>
            {estimate ? (
              <p>
                {t("每人剩食", "Waste per diner")} {num(estimate.baseline)} →{" "}
                {num(estimate.current)} g · {t("目標減量", "Reduction target")}{" "}
                {current.target}% · {t("缺餐", "Shortages")}{" "}
                {totals(result.before).short}/{result.before.length} →{" "}
                {totals(result.after).short}/{count}
              </p>
            ) : (
              <p>
                {t(
                  "每種菜單和活動狀態在試行前後各需至少兩餐。",
                  "Each menu and event group needs two or more lunches both before and during the trial.",
                )}
              </p>
            )}
            <details>
              <summary>{t("比較方法與日期", "Comparison and dates")}</summary>
              <p>
                {t(
                  "試行前 14 餐中，依菜單和活動狀態分組比較所有未標措施的餐次。先算各餐每人剩食，再按試行各組餐次占比加權。相鄰午餐可能相關，無法證明因果。",
                  "We use untreated lunches from the prior 14, grouped by menu and event. Daily grams per diner are weighted by the trial mix. Nearby lunches may be correlated. This comparison cannot establish cause.",
                )}
              </p>
              {estimate && (
                <p>
                  {t("平均差異", "Mean difference")}{" "}
                  {num(estimate.difference, 2)} {t("公克／人", "g per diner")} ·{" "}
                  {t("Welch t 95% 區間", "95% Welch t interval")} [
                  {estimate.bounds.map((x) => num(x, 2)).join(", ")}]
                </p>
              )}
              <table className="text-sm w-full">
                <tbody>
                  {[result.before, result.after].map((group, i) => (
                    <tr key={i}>
                      <th className="pr-3 text-left">
                        {i ? t("試行", "Trial") : t("對照", "Before")} (
                        {group.length})
                      </th>
                      <td>{group.map((m) => m.date).join(", ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {current.included && (
                <p>
                  {t(
                    "納入的餐次已固定，重量更正仍會更新結果。",
                    "Included lunches are fixed. Correcting weights still updates the result.",
                  )}
                </p>
              )}
            </details>
          </>
        )}
        <small className="block">
          {t("期間未標示措施的午餐", "Untagged lunches during the trial")} ·{" "}
          {unmarked}
        </small>
        {current.closed ? (
          <small>
            {" "}
            · {t("結束", "Closed")} {current.closed} {current.note}
          </small>
        ) : (
          <details className="mt-3">
            <summary>{t("結束試行並備註", "Close trial with a note")}</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const note = String(
                  new FormData(e.currentTarget).get("note"),
                ).trim();
                select(current.id);
                error(
                  !save({
                    ...data,
                    trials: list.map((x) =>
                      x === current ? { ...x, note, closed: day() } : x,
                    ),
                  }),
                );
              }}
            >
              <label>
                {t("下次調整", "What to change next")}
                <input name="note" maxLength={200} />
              </label>
              <button className="secondary mt-2">
                {t("結束試行", "Close trial")}
              </button>
              {failed && (
                <p className="error" role="alert">
                  {t("無法儲存。", "Could not save.")}
                </p>
              )}
            </form>
          </details>
        )}
      </section>
      {legacy}
    </>
  );
}
