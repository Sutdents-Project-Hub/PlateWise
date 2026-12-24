import { useRef, useState } from "react";
import { Carrot, CookingPot, Sparkles, Store } from "lucide-react";
import { causes, day, key, ordered, type Pantry, type Waste } from "../core";
import {
  addHouseholdWaste,
  addStockWaste,
  deleteWaste,
  estimatedNote,
  lastPortion,
  returnable,
  remainingGrams,
  setClearDay,
  stockFor,
  weighedNote,
} from "../home-core";
import { Food } from "../pictures";
import { local, Modal, niceDate, weight, type View } from "../ui";
import { causeLabels, commonFoods, foodInfo } from "./foods";

const causeIcons = { unused: Carrot, cooked: CookingPot, dining: Store };

export function WasteLog({ t, data, save, from }: View & { from?: Pantry }) {
  const [food, setFood] = useState(from?.food ?? "");
  const maximum = from ? remainingGrams(from) : 100000000;
  const [grams, setGrams] = useState(from ? String(maximum) : "");
  const [date, setDate] = useState(day);
  const [loggedDate, setLoggedDate] = useState("");
  const [weighed, setWeighed] = useState(false);
  const [notice, setNotice] = useState<"saved" | "error" | "input">();
  // A general entry that matches stock waits here for the household's answer.
  const [asked, setAsk] = useState<{ cause: Waste["cause"]; form: string }>();
  const labels = causeLabels(t);
  const today = day();
  const clearToday = data.clear.includes(today);
  const wasteToday = data.waste.some((row) => row.date === today);
  const [clearError, setClearError] = useState(false);
  const recent = ordered(data.waste);
  const chips = [
    ...new Map(
      [...recent.slice(0, 30).map((row) => row.food), ...commonFoods].map(
        (name) => [key(name), name],
      ),
    ).values(),
  ].slice(0, 8);
  const portion = foodInfo(food);
  const previous = lastPortion(data.waste, food);

  const form = [food, grams, date].join("|");
  const pending = asked?.form === form ? asked.cause : undefined;
  const stock = from
    ? []
    : stockFor(data.pantry, foodInfo(food)?.food ?? food.trim(), date);
  const stockGrams = stock.reduce((n, batch) => n + remainingGrams(batch), 0);
  const ask = stockGrams > 0 ? pending : undefined;

  function log(cause: Waste["cause"], fromStock?: boolean) {
    const name = foodInfo(food)?.food ?? food.trim();
    const amount = Number(grams);
    if (
      !name ||
      name.length > 60 ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > maximum ||
      !date ||
      date > today ||
      (from && date < from.bought)
    ) {
      setNotice("input");
      return;
    }
    // Eating out is never taken from the pantry, so only ask for the other causes.
    if (
      !from &&
      fromStock === undefined &&
      stock.length &&
      cause !== "dining"
    ) {
      setNotice(undefined);
      setAsk({ cause, form });
      return;
    }
    const row: Waste = {
      id: crypto.randomUUID(),
      food: name,
      grams: amount,
      date,
      cause,
      note: weighed ? weighedNote : estimatedNote,
    };
    const next = fromStock
      ? addStockWaste(data, row)
      : addHouseholdWaste(data, row, from?.id);
    if (next && save(next)) {
      setAsk(undefined);
      setLoggedDate(date);
      setDate(today);
      setClearError(false);
      setNotice("saved");
      if (!from) {
        setFood("");
        setGrams("");
        setWeighed(false);
      }
    } else setNotice("error");
  }

  return (
    <section className={from ? "space-y-3" : "card space-y-3"}>
      {!from && (
        <>
          <h2>{t("記錄丟掉的食物", "Log what you threw away")}</h2>
          {!wasteToday && (
            <div className="home-day-result">
              {clearToday && (
                <p role="status">
                  {t("今天已記錄零剩食。", "Zero waste logged for today.")}
                </p>
              )}
              <button
                className="secondary"
                type="button"
                onClick={() => {
                  const next = setClearDay(data, today, !clearToday);
                  if (next && save(next)) {
                    setClearError(false);
                    setNotice(undefined);
                  } else setClearError(true);
                }}
              >
                <Sparkles aria-hidden="true" />
                {clearToday
                  ? t("復原今天的零剩食", "Undo zero-waste entry")
                  : t("今天沒有丟掉食物", "Nothing thrown away today")}
              </button>
              {clearError && (
                <p className="error" role="alert">
                  {t("儲存失敗，請再試一次。", "Save failed. Try again.")}
                </p>
              )}
            </div>
          )}
          <div className="tiles three">
            {chips.map((name) => (
              <button
                key={name}
                type="button"
                className="secondary tile"
                aria-pressed={key(local(name, t)) === key(food)}
                onClick={() => {
                  setFood(local(name, t));
                  const preset =
                    foodInfo(name)?.grams ?? lastPortion(data.waste, name);
                  setGrams(preset ? String(preset) : "");
                  setWeighed(false);
                  setNotice(undefined);
                }}
              >
                <Food name={name} />
                <span>{local(name, t)}</span>
              </button>
            ))}
          </div>
          <label>
            {t("食物", "Food")}
            <input
              value={food}
              maxLength={60}
              onChange={(event) => {
                setFood(event.target.value);
                setGrams("");
                setWeighed(false);
                setNotice(undefined);
              }}
            />
          </label>
          {portion && (
            <div className="home-sizes">
              {([0.5, 1, 2] as const).map((size) => (
                <button
                  type="button"
                  className="secondary"
                  key={size}
                  aria-pressed={
                    !weighed &&
                    Number(grams) === Math.round(portion.grams * size)
                  }
                  onClick={() => {
                    setGrams(String(Math.round(portion.grams * size)));
                    setWeighed(false);
                    setNotice(undefined);
                  }}
                >
                  {t(
                    `${size === 0.5 ? "半" : size} ${portion.unit[0]}`,
                    `${size === 0.5 ? "½" : size} ${portion.unit[1]}${size === 2 ? "s" : ""}`,
                  )}
                  <small>
                    {t(
                      `約 ${Math.round(portion.grams * size)} 公克`,
                      `est. ${Math.round(portion.grams * size)} g`,
                    )}
                  </small>
                </button>
              ))}
            </div>
          )}
          {!portion && previous && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setGrams(String(previous));
                setWeighed(false);
                setNotice(undefined);
              }}
            >
              {t(
                `沿用上次份量（約 ${previous} 公克）`,
                `Use last portion (est. ${previous} g)`,
              )}
            </button>
          )}
        </>
      )}
      <label>
        {t("重量（公克）", "Weight (grams)")}
        <input
          value={grams}
          type="number"
          min="1"
          max={maximum}
          inputMode="numeric"
          onChange={(event) => {
            setGrams(event.target.value);
            setNotice(undefined);
          }}
        />
      </label>
      {!from && (
        <label className="home-weighed">
          <input
            type="checkbox"
            checked={weighed}
            onChange={(event) => setWeighed(event.target.checked)}
          />
          {t("用秤量過", "Weighed on a scale")}
        </label>
      )}
      <details>
        <summary>
          {t("選其他日期", "Choose another date")}
          {date !== today && ` · ${niceDate(date, t, false)}`}
        </summary>
        <label>
          {t("剩食日期", "Waste date")}
          <input
            type="date"
            max={today}
            min={from?.bought}
            value={date}
            onChange={(event) => {
              setDate(event.target.value);
              setNotice(undefined);
            }}
          />
        </label>
      </details>
      {ask && (
        <div
          className="home-day-result"
          role="group"
          aria-labelledby="stock-ask"
        >
          <p id="stock-ask">
            <b>{labels[ask]}</b> ·{" "}
            {t(
              `家裡還有 ${weight(stockGrams)} 的${local(food.trim(), t)}。要從庫存扣掉嗎？`,
              `You have ${weight(stockGrams)} of ${local(food.trim(), t)} in stock. Take it out of stock?`,
            )}
          </p>
          {Number(grams) > stockGrams && (
            <p className="soft">
              {t(
                `只會扣庫存的 ${weight(stockGrams)}，多出的部分照樣記為剩食。`,
                `Only ${weight(stockGrams)} comes out of stock. The rest is still logged as waste.`,
              )}
            </p>
          )}
          <div className="home-actions">
            <button
              type="button"
              className="primary"
              autoFocus
              onClick={() => log(ask, true)}
            >
              {t("扣庫存", "Take out of stock")}
            </button>
            <button
              type="button"
              className="secondary"
              onClick={() => log(ask, false)}
            >
              {t("不扣庫存", "Keep stock as is")}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => setAsk(undefined)}
            >
              {t("取消", "Cancel")}
            </button>
          </div>
        </div>
      )}
      <fieldset className="home-cause">
        <legend>
          {from
            ? t("以所選原因轉為剩食", "Move to waste with this cause")
            : t("選原因並儲存", "Choose a cause to save")}
        </legend>
        {from ? (
          <form
            className="home-actions items-end"
            onSubmit={(event) => {
              event.preventDefault();
              const cause = new FormData(event.currentTarget).get("cause");
              if (cause === "unused" || cause === "cooked") log(cause);
            }}
          >
            <label>
              {t("原因", "Cause")}
              <select
                name="cause"
                aria-label={t("原因", "Cause")}
                defaultValue="unused"
              >
                <option value="unused">{labels.unused}</option>
                <option value="cooked">{labels.cooked}</option>
              </select>
            </label>
            <button className="primary">
              {t("轉為剩食", "Move to waste")}
            </button>
          </form>
        ) : (
          <div className="tiles three">
            {causes.map((cause) => {
              const Icon = causeIcons[cause];
              return (
                <button
                  type="button"
                  className="secondary tile"
                  onClick={() => log(cause)}
                  key={cause}
                >
                  <Icon aria-hidden="true" />
                  <span>{labels[cause]}</span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
      {!from && (
        <details>
          <summary>
            {t("份量估算從哪裡來？", "Where do portion estimates come from?")}
          </summary>
          <p className="text-sm mt-2">
            {t(
              "預設為粗估：熟飯 160 公克／碗、高麗菜 80 公克／拳、去殼蛋 50 公克／顆、蘋果可食部分 180 公克／顆、麵包 30 公克／片。可改成實際公克數。",
              "Rough defaults: cooked rice 160 g per bowl, chopped cabbage 80 g per fist, shelled egg 50 g each, edible apple 180 g each and bread 30 g per slice. Edit the grams to match your serving.",
            )}
          </p>
        </details>
      )}
      {notice && (
        <p
          role={notice === "saved" ? "status" : "alert"}
          className={notice === "saved" ? "" : "error"}
        >
          {notice === "saved"
            ? loggedDate === today
              ? t("已記錄今天的剩食。", "Logged for today.")
              : t(
                  `已記錄 ${niceDate(loggedDate, t)} 的剩食。`,
                  `Logged for ${niceDate(loggedDate, t)}.`,
                )
            : notice === "input"
              ? from
                ? t(
                    `請填 1 至 ${maximum} 公克和採買日到今天之間的日期。`,
                    `Enter 1 to ${maximum} g and a date from purchase through today.`,
                  )
                : t(
                    "請填食物、有效日期和正整數公克數。",
                    "Enter a food, a valid date and a positive weight in whole grams.",
                  )
              : t(
                  "儲存失敗。請確認空間後再試。",
                  "Save failed. Check available storage and try again.",
                )}
        </p>
      )}
    </section>
  );
}

export function WasteHistory({ t, data, save }: View) {
  const [limit, setLimit] = useState(10);
  const [failed, setFailed] = useState(false);
  const [target, setTarget] = useState<Waste>();
  const labels = causeLabels(t);
  const summary = useRef<HTMLElement>(null);
  if (!data.waste.length) return null;
  const owner = target
    ? data.pantry.find((item) => item.id === target.batch)
    : undefined;
  const back = target ? returnable(data, target) : 0;
  function remove(returnStock: boolean) {
    if (!target) return;
    const next = deleteWaste(data, target.id, returnStock);
    const saved = next !== null && save(next);
    setFailed(!saved);
    if (saved) {
      setTarget(undefined);
      requestAnimationFrame(() => summary.current?.focus());
    }
  }
  return (
    <section className="card">
      <details>
        <summary ref={summary}>
          {t("最近的剩食紀錄", "Recent waste entries")}
        </summary>
        {ordered(data.waste)
          .slice(0, limit)
          .map((entry) => (
            <div className="pair" key={entry.id}>
              <div>
                <b>{local(entry.food, t)}</b>
                <p>
                  {niceDate(entry.date, t)} · {labels[entry.cause]}
                </p>
              </div>
              <div>
                <p>
                  {weight(entry.grams)} ·{" "}
                  {entry.note === weighedNote
                    ? t("秤重", "Weighed")
                    : entry.note === estimatedNote
                      ? t("估計", "Estimate")
                      : t("紀錄值", "Recorded")}
                </p>
                <button
                  className="link"
                  onClick={() => {
                    setFailed(false);
                    setTarget(entry);
                  }}
                >
                  {t("刪除剩食", "Delete waste entry")}
                </button>
              </div>
            </div>
          ))}
        {data.waste.length > limit && (
          <button className="secondary" onClick={() => setLimit(limit + 10)}>
            {t("顯示更早紀錄", "Show older entries")}
          </button>
        )}
      </details>
      {target && (
        <Modal
          t={t}
          title={t("刪除剩食紀錄？", "Delete waste entry?")}
          close={() => setTarget(undefined)}
        >
          <div className="space-y-3">
            <p>
              {t(
                `${niceDate(target.date, t)} 的 ${local(target.food, t)}，${weight(target.grams)}。`,
                `${local(target.food, t)} on ${niceDate(target.date, t)}, ${weight(target.grams)}.`,
              )}
            </p>
            <p>
              {owner
                ? t(
                    `這筆是從 ${owner.bought} 買的${local(owner.food, t)}扣掉的。要把 ${weight(back)} 放回庫存嗎？若不放回，庫存維持現狀，這些重量視為已用掉。`,
                    `This came out of the ${local(owner.food, t)} bought on ${owner.bought}. Put ${weight(back)} back? If not, stock stays as it is and the weight counts as used.`,
                  )
                : target.batch
                  ? t(
                      "對應的採買紀錄已刪除，庫存不會改變。",
                      "Its purchase entry is gone, so stock won’t change.",
                    )
                  : t(
                      "這筆沒有連到庫存，庫存不會改變。",
                      "This entry isn’t linked to stock, so stock won’t change.",
                    )}
            </p>
            <div className="home-actions">
              <button
                className="secondary"
                onClick={() => setTarget(undefined)}
              >
                {t("取消", "Cancel")}
              </button>
              {owner && (
                <button className="primary" onClick={() => remove(true)}>
                  {t("刪除並放回庫存", "Delete and return to stock")}
                </button>
              )}
              <button
                className={owner ? "secondary" : "primary"}
                onClick={() => remove(false)}
              >
                {owner
                  ? t("只刪除紀錄", "Delete entry only")
                  : t("確認刪除", "Confirm deletion")}
              </button>
            </div>
            {failed && (
              <p className="error" role="alert">
                {t(
                  "刪除失敗，請再試一次。",
                  "Could not delete the entry. Try again.",
                )}
              </p>
            )}
          </div>
        </Modal>
      )}
    </section>
  );
}
