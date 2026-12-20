import { useState } from "react";
import { causes, day, key, ordered, type Pantry, type Waste } from "../core";
import { estimatedNote, weighedNote } from "../home-core";
import { local, weight, type View } from "../ui";
import { causeLabels, commonFoods, foodInfo } from "./foods";

export function WasteLog({ t, data, save, from }: View & { from?: Pantry }) {
  const [food, setFood] = useState(from?.food ?? "");
  const [grams, setGrams] = useState(from ? String(from.grams) : "");
  const [weighed, setWeighed] = useState(false);
  const [notice, setNotice] = useState<"saved" | "error" | "input">();
  const labels = causeLabels(t);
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
      amount > 100000000
    ) {
      setNotice("input");
      return;
    }
    const today = day();
    const row: Waste = {
      id: crypto.randomUUID(),
      food: name,
      grams: amount,
      date: today,
      cause,
      note: weighed ? weighedNote : estimatedNote,
    };
    if (
      save({
        ...data,
        waste: [row, ...data.waste],
        pantry: from
          ? data.pantry.map((item) =>
              item.id === from.id ? { ...item, done: today } : item,
            )
          : data.pantry,
      })
    ) {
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
          <div className="home-actions">
            {chips.map((name) => (
              <button
                key={name}
                type="button"
                className="secondary"
                aria-pressed={key(name) === key(food)}
                onClick={() => {
                  setFood(name);
                  setGrams("");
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
              value={local(food, t)}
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
          max="100000000"
          readOnly={Boolean(from)}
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
              "這些是本頁設定的粗估起點：一碗熟飯 160 克、一拳切好的高麗菜 80 克、一顆去殼蛋 50 克、一顆蘋果可食部分 180 克、一片麵包 30 克。半份除以二，兩份乘以二。餐具和食物大小會變，請按實際重量修改。",
              "These are rough starting values chosen for this page: 160 g for a bowl of cooked rice, 80 g for a fist of chopped cabbage, 50 g for a shelled egg, 180 g for an apple’s edible portion, and 30 g for a slice of bread. Half and double portions scale from those values. Edit the grams to match your serving.",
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
            ? t("已記錄今天的剩食。", "Logged for today.")
            : notice === "input"
              ? t(
                  "請輸入食物和正整數克數。",
                  "Enter a food and a positive weight in whole grams.",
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

export function WasteHistory({ t, data }: View) {
  const labels = causeLabels(t);
  if (!data.waste.length) return null;
  return (
    <section className="card">
      <details>
        <summary>{t("最近的剩食紀錄", "Recent waste entries")}</summary>
        {ordered(data.waste)
          .slice(0, 10)
          .map((entry) => (
            <div className="pair" key={entry.id}>
              <div>
                <b>{local(entry.food, t)}</b>
                <p>
                  {entry.date} · {labels[entry.cause]}
                </p>
              </div>
              <span>
                {weight(entry.grams)} ·{" "}
                {entry.note === weighedNote
                  ? t("秤重", "Weighed")
                  : entry.note === estimatedNote
                    ? t("估計", "Estimate")
                    : t("紀錄值", "Recorded")}
              </span>
            </div>
          ))}
      </details>
    </section>
  );
}
