import { assess, type Finding } from "./review/findings";
import { useState } from "react";
import {
  compare,
  key,
  totals,
  day,
  freshDish,
  votes,
  type Trial as Plan,
  type Meal,
} from "./core";
import { local, num, weight, type T, type View } from "./ui";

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
        {" "}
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

export function Proposal({
  items,
  data,
  t,
  save,
}: View & { items: Finding[] }) {
  const [index, pick] = useState(0);
  const [failed, error] = useState(false);
  const f = items[index] ?? items[0];
  const dish = f?.dish ? local(f.dish, t) : t("全餐", "Whole lunch");
  const action =
    f?.kind === "event"
      ? t("活動日備餐前再確認人數", "Recheck attendance before event-day prep")
      : f?.cause === "portion"
        ? t("提供大小份，可續餐", "Offer two portion sizes with refills")
        : f?.kind === "plate"
          ? t("午餐提早五分鐘開始", "Start lunch five minutes earlier")
          : t("分批烹調，保留備料", "Cook in batches with reserves");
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
              ? t("活動日與一般日未供應量", "Unserved on event vs regular days")
              : f.kind === "plate"
                ? t("近期與前期餐盤剩食", "Plate waste, recent vs prior")
                : t("近期與前期未供應量", "Unserved, recent vs prior")}{" "}
            ·{" "}
            <b>
              {num(f.current)} / {num(f.previous)}{" "}
              {t("公克／人（中位數）", "g per diner (median)")}
            </b>
          </p>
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
                "以中位數差乘用餐人次估計，最高為實際重量。活動日比較至少回看最近 28 餐（若有）。置換檢定已校正多重比較。關聯無法證明因果。",
                "Excess uses the median gap times diners, capped at recorded weight. Event comparisons look back at least 28 lunches when available. Permutation tests adjust for multiple comparisons. Associations cannot establish cause.",
              )}
            </p>
          </details>
          <details key={action + dish}>
            <summary className="font-bold text-sm text-[var(--forest)]">
              {t("設定五餐試行目標", "Plan a five-lunch trial")}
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
                  action:
                    action + " · " + dish.slice(0, 40) + " #" + id.slice(0, 6),
                  cause:
                    f.cause === "portion"
                      ? "portion"
                      : f.kind === "plate"
                        ? "time"
                        : "supply",
                  dish: f.dish,
                  start: day(data.meals.some((m) => m.date === day()) ? 1 : 0),
                  created: day(),
                  target,
                  lunches: 5,
                  note: "",
                  closed: null,
                };
                error(!save({ ...data, trials: [trial, ...data.trials] }));
              }}
            >
              <label>
                {t(
                  "預期全餐每人剩食減少百分比（1 至 90）",
                  "Expected reduction in whole-lunch waste per diner (1 to 90%)",
                )}
                <input name="target" type="number" required min="1" max="90" />
              </label>
              <p>
                {t("開始日期", "Starts")}{" "}
                {day(data.meals.some((m) => m.date === day()) ? 1 : 0)}
              </p>
              <button className="primary mt-2">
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
        {t(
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
      meals={data.meals.filter((m) => !registered.has(key(m.action)))}
      t={t}
    />
  );
  if (!current) return legacy;
  const { count, result } = assess(data.meals, current);
  const verdict = {
    worked: t("有效", "Worked"),
    worse: t("變差", "Worse"),
    unclear: t("變化不明顯", "No clear change"),
    insufficient: t("資料不足", "Not enough data"),
  };
  return (
    <>
      <section className="card" key={current.id}>
        <div className="row flex-wrap">
          <h2>{t("試行追蹤", "Trial review")}</h2>
          <span className="tag">
            {count} / {current.lunches} {t("餐", "lunches")}
          </span>
        </div>
        <select
          aria-label={t("選擇試行", "Choose trial")}
          value={current.id}
          onChange={(e) => select(e.target.value)}
        >
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {local(x.action, t)} {x.closed ? t("（已結束）", "(closed)") : ""}
            </option>
          ))}
        </select>
        <p className="mt-2">
          {current.start} ·{" "}
          {t("全餐每人剩食減量目標", "Whole-lunch reduction per diner")}{" "}
          {current.target}%
        </p>
        {!result && !current.closed && (
          <>
            <p>
              {t(
                "從開始日算起，只計入措施名稱相同的午餐。完成後再比較。",
                "Only lunches with this intervention from the start date count. Results appear after the last planned lunch.",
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
                  event: false,
                  short: false,
                  weather: null,
                  pending: false,
                  votes: votes(),
                  dishes: [{ ...freshDish(), name: current.dish ?? "" }],
                })
              }
            >
              {t("記錄這次試行的午餐", "Log a lunch with this trial")}
            </button>
          </>
        )}
        {result && (
          <>
            <h3 className="mt-3">
              {verdict[result.verdict]} ·{" "}
              {result.reached === null
                ? t("無法評估目標", "Target unavailable")
                : result.reached
                  ? t("達標", "Target reached")
                  : t("未達標", "Target missed")}
            </h3>
            {result.bounds && (
              <p>
                <b>
                  {num(totals(result.after).per - totals(result.before).per, 2)}{" "}
                  {t("公克／人", "g per diner")}
                </b>{" "}
                ·{" "}
                {t(
                  "配對差異的 95% 自助法區間",
                  "95% paired bootstrap interval",
                )}{" "}
                [{result.bounds.map((x) => num(x, 2)).join(", ")}]{" "}
                {t("公克／人", "g per diner")}
              </p>
            )}
            <p>
              {t(
                "僅比較最先完成的預定餐次。缺餐增加視為變差，未完全配對則資料不足。",
                "Only the first planned lunches count. More shortages count as worse. Missing pairs mean insufficient evidence.",
              )}
            </p>
            <Comparison {...result} t={t} />
          </>
        )}
        {current.closed ? (
          <p>
            {t("結束日期", "Closed")} {current.closed} · {current.note}
          </p>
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
