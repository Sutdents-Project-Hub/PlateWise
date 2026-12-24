import "./meals.css";
import dishes from "./research/dishes.json";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Flag,
  Plus,
  Scale,
  Trash2,
  UsersRound,
} from "lucide-react";
import {
  day,
  key,
  freshDish,
  reasons,
  sum,
  totals,
  validMenu,
  votes,
  type Dish,
  type Meal,
  type Reason,
} from "./core";
import { validListingTotals } from "./rescue-core";
import { trialTitle } from "./Trial";
import {
  Modal,
  Empty,
  niceDate,
  num,
  weight,
  local,
  why,
  type T,
  type View,
} from "./ui";
import { Split } from "./kinds";
import { Food, Mood } from "./pictures";

// Blank, not zero. Staff must type 0 to record a dish without waste.
const blankDish = (): Dish => ({ ...freshDish(), unserved: NaN, plate: NaN });

export function MealForm({
  t,
  data,
  save,
  initial,
  close,
}: { initial?: Meal; close: () => void } & View) {
  const [m, set] = useState<Meal>(
    () =>
      initial ?? {
        id: crypto.randomUUID(),
        date: data.meals.find((m) => m.date === day()) ? "" : day(),
        people: 0,
        short: false,
        event: false,
        action: "",
        dishes: [blankDish()],
        votes: votes(),
        weather: null,
        pending: false,
      },
  );
  const plan = data.trials.find((p) => key(p.action) === key(m.action));
  const plans = data.trials.filter((p) => !p.closed || p === plan);
  const [extra] = useState(
    () => !!(initial?.weather || (initial?.action && !plan)),
  );
  const [error, err] = useState("");
  // Saved dish name behind each row, so that weighings follow a rename.
  const [origin, track] = useState<(string | null)[]>(
    () => initial?.dishes.map((d) => d.name) ?? [null],
  );
  const [sky, setSky] = useState({
    high: String(initial?.weather?.high ?? ""),
    rain: String(initial?.weather?.rain ?? ""),
  });
  const [scale, show] = useState(false),
    [tare, setTare] = useState(0),
    [gross, setGross] = useState(0);
  const patch = (i: number, v: Partial<Dish>) =>
    set({
      ...m,
      dishes: m.dishes.map((d, k) => (i === k ? { ...d, ...v } : d)),
    });
  return (
    <Modal
      title={
        initial ? t("午餐明細", "Lunch details") : t("記錄午餐", "Log lunch")
      }
      t={t}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const dishes = m.dishes.map((d) =>
            m.pending
              ? { ...d, unserved: d.unserved || 0, plate: d.plate || 0 }
              : d,
          );
          if (data.meals.some((a) => a.date === m.date && a.id !== m.id))
            return err(
              t(
                "這天已有午餐，請從紀錄開啟該餐編輯。",
                "Lunch already exists. Edit it from the log.",
              ),
            );
          if (!validMenu(dishes) || m.dishes.some((d) => !d.name.trim()))
            return err(
              t(
                "菜名不可空白或重複，兩種剩食合計不可超過備餐量。",
                "Use distinct names. Waste cannot exceed the quantity prepared.",
              ),
            );
          if ((sky.high === "") !== (sky.rain === ""))
            return err(
              t(
                "請同時填寫溫度與雨量，或都留白。",
                "Enter both temperature and rain, or leave both blank.",
              ),
            );
          // Weighings point to dish names. Follow a rename, refuse a removal.
          const readings = data.readings.map((r) => {
            if (r.meal !== m.id) return r;
            const row = origin.findIndex((o) => o && key(o) === key(r.dish));
            return row < 0 ? null : { ...r, dish: dishes[row].name };
          });
          if (!readings.every((r) => r !== null))
            return err(
              t(
                "移除的菜已有剩食紀錄，請先到剩食登記撤銷。",
                "A removed dish has leftover entries. Undo them in the leftover log first.",
              ),
            );
          const weather =
            sky.high === "" ? null : { high: +sky.high, rain: +sky.rain };
          const meals = [
            { ...m, dishes, weather },
            ...data.meals.filter((a) => a.id !== m.id),
          ];
          if (!validListingTotals({ meals, surplus: data.surplus }))
            return err(
              t(
                "這餐已有登記媒合的餘食，菜名與未供應重量須涵蓋該數量。",
                "Surplus from this lunch is already listed in Rescue. Keep the dish and enough unserved grams to cover it.",
              ),
            );
          if (save({ ...data, meals, readings })) close();
          else
            err(
              t(
                "未能儲存，請確認數值與裝置儲存空間。",
                "Could not save. Check values and storage.",
              ),
            );
        }}
      >
        {!initial && data.meals.some((a) => a.date === day()) && (
          <div className="hint mb-4">
            {t(
              "今天已有紀錄。請補登其他日期，或至午餐紀錄編輯今天的菜單。",
              "Today is logged. Pick another date or edit today in Lunch log.",
            )}
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label>
            {t("午餐日期", "Lunch date")}
            <input
              required
              type="date"
              max={day()}
              value={m.date}
              onChange={(e) => set({ ...m, date: e.target.value })}
            />
          </label>
          <label>
            {t("用餐人數", "Diners")}
            <input
              required
              type="number"
              inputMode="numeric"
              min="1"
              max="50000"
              value={m.people || ""}
              onChange={(e) => set({ ...m, people: +e.target.value })}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-4 my-4">
          {(["event", "short"] as const).map((f, i) => (
            <label className="check" key={f}>
              <input
                type="checkbox"
                checked={m[f]}
                onChange={(e) => set({ ...m, [f]: e.target.checked })}
              />
              {i
                ? t("有供餐不足", "Food ran out")
                : t("校園活動日", "School event")}
            </label>
          ))}
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={m.pending}
            onChange={(e) =>
              // Placeholder zeros turn blank so that staff type real values.
              set({
                ...m,
                pending: e.target.checked,
                dishes: e.target.checked
                  ? m.dishes
                  : m.dishes.map((d) => ({
                      ...d,
                      unserved: d.unserved || NaN,
                      plate: d.plate || NaN,
                    })),
              })
            }
          />
          {t(
            "剩食稍後再秤（完成前不列入分析）",
            "Waste will be weighed later. Leave this lunch out of results until then.",
          )}
        </label>
        {plans.length > 0 && (
          <label>
            {t("已登記的試行", "Registered trial")}
            <select
              value={plan?.id ?? ""}
              onChange={(e) =>
                set({
                  ...m,
                  action:
                    plans.find((p) => p.id === e.target.value)?.action ?? "",
                })
              }
            >
              <option value="">{t("無", "None")}</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {trialTitle(p, t)}
                </option>
              ))}
            </select>
          </label>
        )}
        <details className="my-3" open={extra || undefined}>
          <summary>
            {t(
              "天氣與其他措施（選填）",
              "Weather and other changes (optional)",
            )}
          </summary>
          <div className="grid grid-cols-2 gap-3 my-4">
            {(["high", "rain"] as const).map((k, i) => (
              <label key={k}>
                {i
                  ? t("雨量 mm（選填）", "Rain mm (optional)")
                  : t("最高溫 °C（選填）", "High °C (optional)")}
                <input
                  type="number"
                  step="any"
                  min={i ? 0 : -60}
                  max={i ? 2000 : 60}
                  value={sky[k]}
                  onChange={(e) => setSky({ ...sky, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {!plan && (
            <label>
              {t("其他措施（選填）", "Other intervention (optional)")}
              <input
                maxLength={100}
                value={m.action}
                placeholder={t("例：可選大小份", "e.g. Choice of portions")}
                onChange={(e) => set({ ...m, action: e.target.value })}
              />
            </label>
          )}
        </details>
        <div className="row my-3">
          <h3>{t("菜單與淨重（g）", "Menu & net grams")}</h3>
          <button type="button" className="link" onClick={() => show(!scale)}>
            <Scale />
            {t("扣容器重", "Tare tool")}
          </button>
        </div>
        {scale && (
          <div className="soft">
            <div className="grid grid-cols-2 gap-3">
              <label>
                {t("秤面讀值 g", "Gross g")}
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={gross || ""}
                  onChange={(e) => setGross(+e.target.value)}
                />
              </label>
              <label>
                {t("空容器 g", "Tare g")}
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={tare || ""}
                  onChange={(e) => setTare(+e.target.value)}
                />
              </label>
            </div>
            {gross >= tare ? (
              <p>
                {t("請將淨重填入下方欄位", "Enter this net value below")}{" "}
                <b>{gross - tare} g</b>
              </p>
            ) : (
              t("重量不足", "Check weights")
            )}
          </div>
        )}
        {m.dishes.map((d, i) => (
          <div className="soft mb-3" key={i}>
            <div className="row">
              <label className="grow">
                {t("菜名", "Dish")} {i + 1}
                <input
                  list="foods"
                  maxLength={60}
                  required
                  value={d.name}
                  onChange={(e) => patch(i, { name: e.target.value })}
                />
              </label>
              {m.dishes.length > 1 && (
                <button
                  type="button"
                  aria-label={t("移除此列", "Remove row") + " " + (i + 1)}
                  className="icon mt-5"
                  onClick={() => {
                    set({ ...m, dishes: m.dishes.filter((_, j) => i !== j) });
                    track(origin.filter((_, j) => i !== j));
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 my-3">
              {(m.pending
                ? (["prepared"] as const)
                : (["prepared", "unserved", "plate"] as const)
              ).map((k, j) => (
                <label key={k}>
                  {
                    [
                      t("備餐", "Prepared"),
                      t("未供應", "Unserved"),
                      t("餐盤剩食", "Plate waste"),
                    ][j]
                  }
                  <input
                    required
                    type="number"
                    inputMode="numeric"
                    min={j ? 0 : 1}
                    max={100000000}
                    value={d[k] || (j && Number.isFinite(d[k]) ? 0 : "")}
                    onChange={(e) => patch(i, { [k]: e.target.valueAsNumber })}
                  />
                </label>
              ))}
            </div>
            {d.plate + d.unserved > d.prepared && (
              <p className="error">
                {t("剩食超過備餐量", "Waste exceeds preparation")}
              </p>
            )}
            <details>
              <summary>
                {t("成本與碳排係數（選填）", "Cost & emissions (optional)")}
              </summary>
              <div className="grid grid-cols-2 gap-3 mt-3">
                {(["price", "carbon"] as const).map((k, j) => (
                  <label key={k}>
                    {j ? "kg CO₂e/kg" : "NT$/kg"}
                    <input
                      type="number"
                      min="0"
                      step="any"
                      max="100000"
                      value={d[k] ?? ""}
                      onChange={(e) =>
                        patch(i, {
                          [k]: e.target.value === "" ? null : +e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
          </div>
        ))}
        <datalist id="foods">
          {[
            ...new Set([
              ...data.meals.flatMap((m) => m.dishes.map((d) => d.name)),
              ...dishes.map(([name]) => String(name)),
            ]),
          ].map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        {m.dishes.length < 30 && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              set({ ...m, dishes: [...m.dishes, blankDish()] });
              track([...origin, null]);
            }}
          >
            <Plus />
            {t("新增菜色", "Add dish")}
          </button>
        )}
        {error && (
          <p role="alert" className="error mt-3">
            {error}
          </p>
        )}
        <button className="primary w-full mt-4">
          {t("儲存午餐", "Save lunch")}
        </button>
      </form>
    </Modal>
  );
}
const datePart = (date: string, options: Intl.DateTimeFormatOptions, t: T) =>
  new Intl.DateTimeFormat(t("zh-TW", "en-US"), {
    ...options,
    timeZone: "UTC",
  }).format(Date.parse(date));
const lunches = (n: number, t: T) =>
  t(`${n} 餐`, `${n} ${n === 1 ? "lunch" : "lunches"}`);
export function Logs({ t, data, add }: View) {
  const [shown, show] = useState(10);
  if (!data.meals.length) return <Empty t={t} add={add} />;
  const months = new Map<string, Meal[]>();
  for (const m of data.meals.slice(0, shown)) {
    const month = m.date.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), m]);
  }
  return (
    <>
      {[...months.values()].map((meals) => (
        <section key={meals[0].date.slice(0, 7)} className="card logMonth">
          <div className="row">
            <h2>
              {datePart(meals[0].date, { year: "numeric", month: "long" }, t)}
            </h2>
            <small>
              {lunches(
                data.meals.filter(
                  (m) => m.date.slice(0, 7) === meals[0].date.slice(0, 7),
                ).length,
                t,
              )}
            </small>
          </div>
          {meals.map((m) => {
            const s = totals([m]);
            return (
              <button key={m.id} className="entry" onClick={() => add(m)}>
                <time dateTime={m.date} className="dateTile">
                  <small>{datePart(m.date, { weekday: "short" }, t)}</small>
                  <b>{Number(m.date.slice(8))}</b>
                </time>
                <div className="min-w-0">
                  <span className="foods">
                    {m.dishes.slice(0, 4).map((d) => (
                      <Food key={d.name} name={d.name} />
                    ))}
                    {m.dishes.length > 4 && (
                      <small>+{m.dishes.length - 4}</small>
                    )}
                    <span className="sr-only">
                      {m.dishes.map((d) => local(d.name, t)).join(", ")}
                    </span>
                  </span>
                  <span className="logFacts">
                    <UsersRound aria-hidden="true" />
                    {m.people}
                    <span className="sr-only">{t("人", "diners")}</span>
                    {m.event && (
                      <span className="tag">
                        <Flag aria-hidden="true" />
                        {t("活動", "Event")}
                      </span>
                    )}
                    {m.pending && (
                      <span className="tag">{t("待秤重", "Not weighed")}</span>
                    )}
                    {m.short && (
                      <span className="tag">{t("缺餐", "Shortage")}</span>
                    )}
                  </span>
                </div>
                <span className="logTotal">
                  {m.pending ? (
                    "…"
                  ) : (
                    <>
                      <b>{weight(s.waste)}</b>
                      <small>
                        {num(s.per)} {t("公克／人", "g / diner")}
                      </small>
                    </>
                  )}
                </span>
                <ChevronRight />
                {!m.pending && (
                  <Split t={t} unserved={s.unserved} plate={s.plate} />
                )}
                {m.action && (
                  <small className="logTrial">
                    {trialTitle(
                      data.trials.find(
                        (p) => key(p.action) === key(m.action),
                      ) ?? { action: m.action, dish: null },
                      t,
                    )}
                  </small>
                )}
              </button>
            );
          })}
        </section>
      ))}
      {shown < data.meals.length && (
        <button className="secondary w-full" onClick={() => show(shown + 20)}>
          {t("顯示較早的紀錄", "Show earlier lunches")} ·{" "}
          {data.meals.length - shown}
        </button>
      )}
    </>
  );
}
// The happy answer comes first, then the reasons food was left.
const answers: Reason[] = ["finished", ...reasons.slice(0, -1)];
export function Feedback({ t, data, save, add }: View) {
  const [id, select] = useState(data.meals[0]?.id),
    [done, setDone] = useState(false),
    [failed, setFailed] = useState(false);
  // Voting swaps the buttons out, so move focus to the new heading.
  const heading = useRef<HTMLHeadingElement>(null),
    swapped = useRef(false);
  useEffect(() => {
    if (swapped.current) heading.current?.focus();
    swapped.current = false;
  }, [done]);
  if (!data.meals.length) return <Empty t={t} add={add} />;
  const m = data.meals.find((m) => m.id === id) ?? data.meals[0];
  function vote(k: Reason) {
    const ok = save({
      ...data,
      meals: data.meals.map((a) =>
        a.id === m.id
          ? { ...m, votes: { ...m.votes, [k]: m.votes[k] + 1 } }
          : a,
      ),
    });
    swapped.current = ok;
    setDone(ok);
    setFailed(!ok);
  }
  return (
    <section className="card max-w-3xl mx-auto text-center">
      <select
        className="w-auto"
        aria-label={t("回饋日期", "Feedback date")}
        value={m.id}
        onChange={(e) => {
          select(e.target.value);
          setDone(false);
        }}
      >
        {data.meals.map((a) => (
          <option key={a.id} value={a.id}>
            {niceDate(a.date, t)}
          </option>
        ))}
      </select>
      {done && <Mood name="finished" className="thanks" />}
      <h2 className="mt-6" ref={heading} tabIndex={-1}>
        {done
          ? t("謝謝你的回饋！", "Thanks for sharing!")
          : t("這餐吃得怎麼樣？", "How was lunch?")}
      </h2>
      <ul className="menu">
        {m.dishes.map((d) => (
          <li key={d.name}>
            <Food name={d.name} />
            {local(d.name, t)}
          </li>
        ))}
      </ul>
      {done ? (
        <button
          className="primary my-4"
          onClick={() => {
            swapped.current = true;
            setDone(false);
          }}
        >
          <Check />
          {t("下一位", "Next diner")}
        </button>
      ) : (
        <div className="answers">
          {answers.map((r) => (
            <button className={"choice " + r} key={r} onClick={() => vote(r)}>
              <Mood name={r} />
              {why(t)[r]}
            </button>
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="error">
          {t("儲存失敗", "Save failed")}
        </p>
      )}
      <small className="block">
        {t(
          "本機匿名計數，每人請選一項",
          "Anonymous on this device, one choice per diner",
        )}{" "}
        · {sum(Object.values(m.votes))} {t("次回覆", "responses")}
      </small>
    </section>
  );
}
