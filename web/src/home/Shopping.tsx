import { Food } from "../pictures";
import { useState } from "react";
import { day } from "../core";
import {
  minCauseDays,
  minPurchaseWeeks,
  portionReminders,
  purchaseWeeks,
  shoppingPlan,
} from "../home-core";
import { local, num, weight, type View } from "../ui";
import { foodInfo } from "./foods";

function HomeReminders({ t, data }: Pick<View, "t" | "data">) {
  const rows = portionReminders(data.waste, day()).filter(
    ({ reduce }) => reduce > 0,
  );
  if (!rows.length) return null;
  return (
    <section className="card space-y-3">
      <h2>{t("下次煮多少？", "How much to cook next time")}</h2>
      {rows.map(({ food, days, grams, reduce }) => (
        <p className="soft" key={food}>
          <b>{local(food, t)}</b> ·{" "}
          {t(
            `${days} 天共剩下 ${weight(grams)}，相似的一餐可試少煮 ${weight(reduce)}（平均每天剩食的一半，向下取整）。`,
            `${weight(grams)} left across ${days} logged days. For a similar meal, try cooking ${weight(reduce)} less (half the daily average, rounded down).`,
          )}
        </p>
      ))}
    </section>
  );
}

export function Shopping({ t, data, save }: View) {
  const [people, setPeople] = useState(String(data.household.people));
  const [meals, setMeals] = useState(String(data.household.meals));
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<
    "saved" | "failed" | "copied" | "manual"
  >();
  const next = { people: Number(people), meals: Number(meals) };
  const valid =
    people !== "" &&
    meals !== "" &&
    Number.isInteger(next.people) &&
    Number.isInteger(next.meals) &&
    next.people >= 1 &&
    next.people <= 50000 &&
    next.meals >= 0 &&
    next.meals <= 21;
  const plan = valid ? shoppingPlan(data, next, day()) : [];
  const list = plan.map((row) => ({
    ...row,
    quantity: Object.hasOwn(changes, row.name)
      ? changes[row.name]
      : String(row.buy),
  }));
  const listValid = list.every(
    ({ quantity }) =>
      quantity !== "" &&
      Number.isSafeInteger(Number(quantity)) &&
      Number(quantity) >= 0,
  );
  const text = list
    .filter(({ quantity }) => Number(quantity) > 0)
    .map(({ food, quantity }) =>
      t(
        `${local(food, t)} · ${quantity} 公克`,
        `${local(food, t)} · ${quantity} g`,
      ),
    )
    .join("\n");
  return (
    <>
      <section className="card space-y-4">
        <h2>{t("下次購物清單", "Next shopping list")}</h2>
        {!valid && (
          <p className="error" role="alert">
            {t(
              "請填正整數人數和 0 到 21 餐。",
              "Enter a positive whole number of people and 0 to 21 meals.",
            )}
          </p>
        )}
        {valid && list.length === 0 && (
          <p className="soft">
            {t(
              "累積更多同種食物的採買後，這裡會顯示建議。",
              "Suggestions will appear after more weeks of buying the same food.",
            )}
          </p>
        )}
        {list.map((row) => {
          const food = foodInfo(row.food);
          const countable = food?.food === "Eggs" || food?.food === "Apple";
          const pieces = countable
            ? Math.max(1, Math.round(row.buy / food.grams))
            : 0;
          const buy = !row.buy
            ? t("這次先不用買", "Skip this purchase")
            : pieces
              ? t(
                  `建議買約 ${pieces} 顆（${weight(row.buy)}）`,
                  `Buy about ${pieces} ${food?.food === "Eggs" ? (pieces === 1 ? "egg" : "eggs") : pieces === 1 ? "apple" : "apples"} (${weight(row.buy)})`,
                )
              : t(
                  `建議買約 ${weight(row.buy)}`,
                  `Buy about ${weight(row.buy)}`,
                );
          const reason =
            next.meals === 0
              ? t("下週沒有安排在家用餐。", "No meals at home are planned.")
              : row.buy === 0
                ? t(
                    `家中還有 ${weight(row.atHome)}，足夠這次使用。`,
                    `The ${weight(row.atHome)} at home covers this trip.`,
                  )
                : row.deduction > 0 && row.atHome > 0
                  ? t(
                      `每週約有 ${weight(row.deduction)} 沒用就丟，家中還有 ${weight(row.atHome)}。`,
                      `About ${weight(row.deduction)} a week went unused, and ${weight(row.atHome)} is still at home.`,
                    )
                  : row.deduction > 0
                    ? t(
                        `每週約有 ${weight(row.deduction)} 沒用就丟。`,
                        `About ${weight(row.deduction)} a week went unused.`,
                      )
                    : row.atHome > 0
                      ? t(
                          `已扣掉家中現有的 ${weight(row.atHome)}。`,
                          `This accounts for the ${weight(row.atHome)} already at home.`,
                        )
                      : t(
                          `依平常採買量與下週用餐安排估算。`,
                          `Based on your usual purchases and next week’s meals.`,
                        );
          return (
            <div key={row.name} className="home-plan-row">
              <div className="home-food">
                <Food name={row.food} />
                <div>
                  <h3>{local(row.food, t)}</h3>
                  <b className="home-buy">{buy}</b>
                  <p className="text-sm">{reason}</p>
                </div>
              </div>
              <label>
                {t("清單重量（公克）", "List grams")}
                <input
                  aria-label={t(
                    `${local(row.food, t)} 清單重量（公克）`,
                    `${local(row.food, t)} list grams`,
                  )}
                  value={row.quantity}
                  type="number"
                  min="0"
                  max={Number.MAX_SAFE_INTEGER}
                  onChange={(event) => {
                    setChanges({ ...changes, [row.name]: event.target.value });
                    setStatus(undefined);
                  }}
                />
              </label>
            </div>
          );
        })}
        {list.length > 0 && (
          <div className="home-actions">
            <button
              className="primary"
              disabled={!listValid || !text}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(text);
                  setStatus("copied");
                } catch {
                  setStatus("manual");
                }
              }}
            >
              {t("複製清單", "Copy list")}
            </button>
            {Object.keys(changes).length > 0 && (
              <button
                className="secondary"
                onClick={() => {
                  setChanges({});
                  setStatus(undefined);
                }}
              >
                {t("回到建議值", "Reset to suggestions")}
              </button>
            )}
          </div>
        )}
        {!listValid && (
          <p role="alert" className="error">
            {t(
              "清單重量請填 0 或正整數。",
              "Enter zero or a positive whole number for each list weight.",
            )}
          </p>
        )}
        {status === "manual" && text && (
          <label>
            {t(
              "無法自動複製。可選取這份清單手動複製。",
              "Automatic copy failed. Select this list to copy it manually.",
            )}
            <textarea
              className="home-copy"
              rows={4}
              readOnly
              value={text}
              onFocus={(event) => event.target.select()}
            />
          </label>
        )}
        {status === "saved" && (
          <p role="status">
            {t("已儲存平常人數和餐數。", "Usual routine saved.")}
          </p>
        )}
        {status === "failed" && (
          <p role="alert" className="error">
            {t("儲存失敗，可再試一次。", "Save failed. Try again.")}
          </p>
        )}
        {status === "copied" && (
          <p role="status">{t("已複製購物清單。", "Shopping list copied.")}</p>
        )}
        <details className="home-shopping-details">
          <summary>{t("下週用餐安排", "Next week’s meals")}</summary>
          <p className="text-sm my-2">
            {t(
              `基準是 ${data.household.people} 人、每週在家吃 ${data.household.meals} 餐。`,
              `Your usual routine is ${data.household.people} people and ${data.household.meals} meals at home a week.`,
            )}
          </p>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (valid)
                setStatus(
                  save({ ...data, household: next }) ? "saved" : "failed",
                );
            }}
          >
            <div className="home-fields">
              <label>
                {t("下週人數", "People next week")}
                <input
                  type="number"
                  required
                  min="1"
                  max="50000"
                  value={people}
                  onChange={(event) => {
                    setPeople(event.target.value);
                    setStatus(undefined);
                  }}
                />
              </label>
              <label>
                {t("下週在家吃幾餐", "Meals at home next week")}
                <input
                  type="number"
                  required
                  min="0"
                  max="21"
                  value={meals}
                  onChange={(event) => {
                    setMeals(event.target.value);
                    setStatus(undefined);
                  }}
                />
              </label>
            </div>
            <button type="submit" className="secondary">
              {t("設為平常人數和餐數", "Save as usual routine")}
            </button>
          </form>
        </details>
        <details className="home-shopping-details">
          <summary>{t("計算方式", "How this is calculated")}</summary>
          <p className="text-sm my-2">
            {t(
              `規則式建議採用前 ${purchaseWeeks} 個完整週，至少要有 ${minPurchaseWeeks} 週採買。同種食物至少記下 ${minCauseDays} 天沒煮就丟才扣減。平均以有紀錄以來的完整週數計算，最多四週，未採買的完整週也計入。最早紀錄落在週中時，從下一個週一開始。以這個平均為基準，按人數及在家用餐餐數調整，最多增減 25%。平常餐數為零時，倍率用 1。最後扣除未過期的剩餘庫存。`,
              `This rule uses the previous ${purchaseWeeks} complete weeks and needs purchases in at least ${minPurchaseWeeks} of them. Unused food is deducted after ${minCauseDays} logged dates for that food. Divide by the complete weeks since the first purchase or waste entry, up to four weeks, including weeks with no purchases. If the first entry is midweek, start the following Monday. That average is scaled by people and home meals, with changes limited to 25%. With zero usual meals, the scale is 1. Subtract the remaining grams of eligible stock.`,
            )}
          </p>
          <p className="text-sm my-2">
            {t(
              "小於 500 公克以 50 公克為一級，500 公克起以 100 公克為一級。仍需少量時至少建議 50 公克。",
              "Round to the nearest 50 g below 500 g or 100 g from 500 g. Any positive need below the first step is shown as at least 50 g.",
            )}
          </p>
          {list.map((row) => (
            <p className="text-sm my-2" key={row.name}>
              <b>{local(row.food, t)}</b> ·{" "}
              {next.meals === 0
                ? t(
                    "下週在家用餐 0 餐 → 買 0 公克。",
                    "0 meals at home next week → buy 0 g.",
                  )
                : t(
                    `${row.records} 筆採買、分布在 ${row.weeks} 週。完整 ${row.elapsedWeeks} 週平均 ${num(row.average, 4)} 公克扣 ${num(row.deduction, 4)} 公克（${row.unusedDays} 天共記下 ${num(row.unused)} 公克未使用），乘 ${num(row.scale, 4)}。限幅後 ${num(row.adjusted, 4)} 公克，扣庫存 ${num(row.atHome)} 公克，取非負值 ${num(row.needed, 4)} 公克，再取整為 ${num(row.buy)} 公克。`,
                    `${row.records} purchases across ${row.weeks} buying weeks. Across ${row.elapsedWeeks} complete weeks, start with ${num(row.average, 4)} g/week, subtract ${num(row.deduction, 4)} g (${num(row.unused)} g unused across ${row.unusedDays} days), then multiply by ${num(row.scale, 4)}. After the cap, ${num(row.adjusted, 4)} g minus ${num(row.atHome)} g in stock gives ${num(row.needed, 4)} g after flooring at zero, rounded to ${num(row.buy)} g.`,
                  )}
            </p>
          ))}
        </details>
      </section>
      <HomeReminders t={t} data={data} />
    </>
  );
}
