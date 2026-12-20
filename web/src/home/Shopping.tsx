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

export function HomeReminders({
  t,
  data,
  dining = false,
}: Pick<View, "t" | "data"> & { dining?: boolean }) {
  const rows = portionReminders(data.waste, day()).filter(
    ({ cause, reduce }) =>
      dining ? cause === "dining" : cause === "cooked" && reduce > 0,
  );
  if (!rows.length) return null;
  return (
    <section className="card space-y-3">
      <h2>
        {dining
          ? t("下次點餐", "Next order")
          : t("下次煮多少？", "How much to cook next time")}
      </h2>
      {rows.map(({ food, days, grams, reduce }) => (
        <p className="soft" key={food}>
          <b>{local(food, t)}</b> ·{" "}
          {dining
            ? t(
                `${days} 天共剩下 ${weight(grams)}，下次試試小份或分食。`,
                `${weight(grams)} left across ${days} logged days. Try a smaller order or share next time.`,
              )
            : t(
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
        `${local(food, t)} · ${quantity} 克`,
        `${local(food, t)} · ${quantity} g`,
      ),
    )
    .join("\n");
  return (
    <>
      <section className="card space-y-4">
        <h2>{t("下次購物清單", "Next shopping list")}</h2>
        <p>
          {t(
            `規則式建議使用前 ${purchaseWeeks} 個完整週，至少要有 ${minPurchaseWeeks} 週採買。至少 ${minCauseDays} 天記下沒煮就丟的同種食材，才會用剩食調低採買量。`,
            `Rule-based suggestions use the last ${purchaseWeeks} complete weeks and require purchases in at least ${minPurchaseWeeks} of them. Only never-cooked waste can lower buying, after logs on ${minCauseDays} days for that food.`,
          )}
        </p>
        <p className="text-sm">
          {t(
            `以平常 ${data.household.people} 人、每週在家吃 ${data.household.meals} 餐為基準。前四週假定人數和餐數相同。若平常餐數為零，維持原比例。`,
            `Usual week: ${data.household.people} people and ${data.household.meals} meals at home. The same routine is assumed for all past weeks. If the usual meal count is zero, the scale stays at 1.`,
          )}
        </p>
        <p className="text-sm">
          {t(
            "庫存以整批計算，已過食用期限的批次不扣。建議買量四捨五入到整克，最低為零。",
            "Stock counts whole batches and skips those past their use-by date. List suggestions round to whole grams, with a minimum of zero.",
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
        {list.map((row) => (
          <div key={row.name} className="home-plan-row">
            <div>
              <h3>{local(row.food, t)}</h3>
              <p className="text-sm">
                {next.meals === 0
                  ? t(
                      `${row.records} 筆採買、分布在 ${row.weeks} 週。下週在家吃 0 餐，建議買 0 克。`,
                      `${row.records} purchases across ${row.weeks} weeks. With 0 meals at home next week, buy 0 g.`,
                    )
                  : t(
                      `${row.records} 筆採買、分布在 ${row.weeks} 週（週平均 ${num(row.average, 2)} 克），減去 ${num(row.deduction, 2)} 克（${row.unusedDays} 天共記下 ${num(row.unused)} 克沒煮就丟），乘 ${num(row.scale, 4)}，以週平均上下 25% 為限得到 ${num(row.adjusted, 2)} 克，再扣家中 ${num(row.atHome)} 克，建議買 ${num(row.buy)} 克。`,
                      `${row.records} purchases over ${row.weeks} weeks (mean ${num(row.average, 2)} g) minus ${num(row.deduction, 2)} g (${num(row.unused)} g never cooked across ${row.unusedDays} days), scaled by ${num(row.scale, 4)} and capped within 25% of the mean, gives ${num(row.adjusted, 2)} g before subtracting ${num(row.atHome)} g at home, so buy ${num(row.buy)} g.`,
                    )}
              </p>
            </div>
            <label>
              {t("清單重量（克）", "List grams")}
              <input
                aria-label={t(
                  `${local(row.food, t)} 清單重量（克）`,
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
        ))}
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
      </section>
      <HomeReminders t={t} data={data} />
    </>
  );
}
