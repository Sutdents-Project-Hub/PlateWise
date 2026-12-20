import { useState } from "react";
import { causes, day, key, ordered, type Pantry, type Waste } from "../core";
import {
  addHouseholdWaste,
  estimatedNote,
  remainingGrams,
  setClearDay,
  weighedNote,
} from "../home-core";
import { local, weight, type View } from "../ui";
import { causeLabels, commonFoods, foodInfo } from "./foods";

export function WasteLog({ t, data, save, from }: View & { from?: Pantry }) {
  const [food, setFood] = useState(from?.food ?? "");
  const maximum = from ? remainingGrams(from) : 100000000;
  const [grams, setGrams] = useState(from ? String(maximum) : "");
  const [date, setDate] = useState(day);
  const [loggedDate, setLoggedDate] = useState("");
  const [weighed, setWeighed] = useState(false);
  const [notice, setNotice] = useState<"saved" | "error" | "input">();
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
  const previous = recent.find((row) => key(row.food) === key(food));

  function log(cause: Waste["cause"]) {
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
    const row: Waste = {
      id: crypto.randomUUID(),
      food: name,
      grams: amount,
      date,
      cause,
      note: weighed ? weighedNote : estimatedNote,
    };
    const next = addHouseholdWaste(data, row, from?.id);
    if (next && save(next)) {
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
          <div className="home-actions">
            {chips.map((name) => (
              <button
                key={name}
                type="button"
                className="secondary"
                aria-pressed={key(local(name, t)) === key(food)}
                onClick={() => {
                  setFood(local(name, t));
                  const preset =
                    foodInfo(name)?.grams ??
                    recent.find((row) => key(row.food) === key(name))?.grams;
                  setGrams(preset ? String(preset) : "");
                  setWeighed(false);
                  setNotice(undefined);
                }}
              >
                {local(name, t)}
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
                      `約 ${Math.round(portion.grams * size)} 克`,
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
                setGrams(String(previous.grams));
                setWeighed(false);
                setNotice(undefined);
              }}
            >
              {t(
                `沿用上次份量（約 ${previous.grams} 克）`,
                `Use last portion (est. ${previous.grams} g)`,
              )}
            </button>
          )}
        </>
      )}
      <label>
        {t("重量（克）", "Weight (grams)")}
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
          {date !== today && ` · ${date}`}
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
          <div className="home-actions">
            {causes.map((cause) => (
              <button
                type="button"
                className="secondary"
                onClick={() => log(cause)}
                key={cause}
              >
                {labels[cause]}
              </button>
            ))}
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
              "預設為粗估：熟飯 160 克／碗、高麗菜 80 克／拳、去殼蛋 50 克／顆、蘋果可食部分 180 克／顆、麵包 30 克／片。可改成實際克數。",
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
              : t(`已記錄 ${loggedDate} 的剩食。`, `Logged for ${loggedDate}.`)
            : notice === "input"
              ? from
                ? t(
                    `請填 1 至 ${maximum} 克和採買日到今天之間的日期。`,
                    `Enter 1 to ${maximum} g and a date from purchase through today.`,
                  )
                : t(
                    "請填食物、有效日期和正整數克數。",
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
  const labels = causeLabels(t);
  if (!data.waste.length) return null;
  return (
    <section className="card">
      <details>
        <summary>{t("最近的剩食紀錄", "Recent waste entries")}</summary>
        {ordered(data.waste)
          .slice(0, limit)
          .map((entry) => (
            <div className="pair" key={entry.id}>
              <div>
                <b>{local(entry.food, t)}</b>
                <p>
                  {entry.date} · {labels[entry.cause]}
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
                  onClick={(event) => {
                    if (
                      !window.confirm(
                        t(
                          `刪除 ${entry.date} 的 ${local(entry.food, t)} 剩食紀錄？庫存數量會維持原值。`,
                          `Delete the ${local(entry.food, t)} waste entry from ${entry.date}? Stock quantities will stay as recorded.`,
                        ),
                      )
                    )
                      return;
                    const summary = event.currentTarget
                      .closest("details")
                      ?.querySelector("summary");
                    const saved = save({
                      ...data,
                      waste: data.waste.filter(({ id }) => id !== entry.id),
                    });
                    setFailed(!saved);
                    if (saved) summary?.focus();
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
        {failed && (
          <p className="error" role="alert">
            {t(
              "刪除失敗，請再試一次。",
              "Could not delete the entry. Try again.",
            )}
          </p>
        )}
      </details>
    </section>
  );
}
