import { useState } from "react";
import { day, type Pantry as Batch } from "../core";
import { useFirst } from "../home-core";
import { local, Modal, weight, type View } from "../ui";
import { foodInfo } from "./foods";
import { WasteLog } from "./WasteLog";

type Action =
  | { type: "edit"; item?: Batch }
  | { type: "used" | "waste" | "delete"; item: Batch };

export function Pantry(props: View) {
  const { t, data, save } = props;
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState("");
  const today = day();
  const active = useFirst(data.pantry);
  const closed = data.pantry
    .filter(({ done }) => done !== null)
    .sort((a, b) => (b.done ?? "").localeCompare(a.done ?? ""));
  const ideas = active.flatMap((item) => {
    const info = foodInfo(item.food);
    return info && item.useBy && item.useBy >= today && item.useBy <= day(3)
      ? [info]
      : [];
  });
  const uniqueIdeas = [
    ...new Map(ideas.map((idea) => [idea.food, idea])).values(),
  ];
  const close = () => {
    setAction(undefined);
    setNotice("");
  };
  function write(pantry: Batch[]) {
    if (save({ ...data, pantry })) {
      close();
      return true;
    }
    setNotice(
      t(
        "無法儲存，原紀錄仍保留。",
        "Save failed. Your original record is still there.",
      ),
    );
    return false;
  }

  return (
    <>
      <section className="card space-y-3">
        <div className="home-heading">
          <h2>{t("家裡還有什麼？", "What’s at home?")}</h2>
          <button
            className="primary"
            onClick={() => setAction({ type: "edit" })}
          >
            {t("記錄採買", "Log a purchase")}
          </button>
        </div>
        <p className="text-sm">
          {t(
            "先用日期較近的食物。每筆紀錄是一批採買。",
            "Use the earliest dates first. Each entry is one purchase batch.",
          )}
        </p>
        {!active.length && (
          <p className="soft">
            {t(
              "還沒有庫存。記下最近買的食物。",
              "Your pantry is empty. Log a recent purchase.",
            )}
          </p>
        )}
        {active.map((item) => (
          <div className="home-pantry-row" key={item.id}>
            <div>
              <b>{local(item.food, t)}</b> · {weight(item.grams)}
              <p>
                {item.useBy
                  ? t(`食用期限 ${item.useBy}`, `Use by ${item.useBy}`)
                  : t("未填食用期限", "No use-by date")}
              </p>
              {item.useBy && item.useBy < today && (
                <span className="tag">
                  {t("已過食用期限", "Past use-by date")}
                </span>
              )}
            </div>
            <div className="home-actions">
              <button
                className="secondary"
                onClick={() => setAction({ type: "used", item })}
              >
                {t("用完了", "Used up")}
              </button>
              <button
                className="secondary"
                onClick={() => setAction({ type: "waste", item })}
              >
                {t("丟掉了", "Discarded")}
              </button>
              <button
                className="link"
                onClick={() => setAction({ type: "edit", item })}
              >
                {t("編輯", "Edit")}
              </button>
            </div>
          </div>
        ))}
        {closed.length > 0 && (
          <details>
            <summary>
              {t("已結束的採買紀錄", "Closed purchase batches")} (
              {closed.length})
            </summary>
            {closed.map((item) => (
              <div className="home-pantry-row" key={item.id}>
                <div>
                  <b>{local(item.food, t)}</b> · {weight(item.grams)}
                  <p>
                    {t("採買日期", "Bought")} {item.bought} ·{" "}
                    {t("結束日期", "Closed")} {item.done}
                  </p>
                </div>
                <button
                  className="link"
                  onClick={() => setAction({ type: "edit", item })}
                >
                  {t("編輯", "Edit")}
                </button>
              </div>
            ))}
          </details>
        )}
      </section>
      {uniqueIdeas.length > 0 && (
        <section className="card space-y-3">
          <h2>{t("先用掉這些食物", "Use these up first")}</h2>
          <p className="text-sm">
            {t(
              "依食材配對的簡單點子。請遵守包裝的保存方式與食用期限。若不確定保存是否安全，就不要食用。",
              "Simple ideas matched by ingredient. Follow the label’s storage instructions and use-by date. If you’re unsure it was stored safely, don’t eat it.",
            )}
          </p>
          <ul className="home-ideas">
            {uniqueIdeas.map(({ zh, food, idea }) => (
              <li className="soft" key={food}>
                <b>{t(zh, food)}</b>
                <p>{t(idea[0], idea[1])}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {action && (
        <Modal
          t={t}
          close={close}
          title={
            action.type === "edit"
              ? action.item
                ? t("更正採買紀錄", "Correct purchase entry")
                : t("記錄採買", "Log a purchase")
              : action.type === "used"
                ? t("整批已用完？", "Used up the whole batch?")
                : action.type === "waste"
                  ? t("記錄整批丟掉的食物", "Log the whole discarded batch")
                  : t("刪除採買紀錄？", "Delete purchase entry?")
          }
        >
          {action.type === "edit" && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const name = String(form.get("food")).trim();
                const grams = Number(form.get("grams"));
                const bought = String(form.get("bought"));
                const useBy = String(form.get("useBy")) || null;
                if (
                  !name ||
                  !Number.isInteger(grams) ||
                  grams < 1 ||
                  grams > 100000000 ||
                  bought > (action.item?.done ?? today) ||
                  (useBy !== null && useBy < bought)
                ) {
                  setNotice(
                    t(
                      "請檢查食物、克數及日期。食用期限不能早於採買日。",
                      "Check the food, grams and dates. Use-by must be on or after the purchase date.",
                    ),
                  );
                  return;
                }
                const row = {
                  id: action.item?.id ?? crypto.randomUUID(),
                  food: foodInfo(name)?.food ?? name,
                  grams,
                  left: null,
                  bought,
                  useBy,
                  done: action.item?.done ?? null,
                };
                write(
                  action.item
                    ? data.pantry.map((item) =>
                        item.id === row.id ? row : item,
                      )
                    : [row, ...data.pantry],
                );
              }}
            >
              {action.item && (
                <p className="soft">
                  {t(
                    "儲存會更正原始採買紀錄，並更新購物建議。已記下的剩食維持原值。",
                    "Saving corrects the original purchase and updates shopping suggestions. Existing waste entries keep their values.",
                  )}
                </p>
              )}
              <label>
                {t("食物", "Food")}
                <input
                  name="food"
                  required
                  maxLength={60}
                  defaultValue={local(action.item?.food ?? "", t)}
                />
              </label>
              <label>
                {t("購買重量（克）", "Purchased weight (grams)")}
                <input
                  name="grams"
                  type="number"
                  required
                  min="1"
                  max="100000000"
                  defaultValue={action.item?.grams}
                />
              </label>
              <label>
                {t("採買日期", "Purchase date")}
                <input
                  name="bought"
                  type="date"
                  required
                  max={action.item?.done ?? today}
                  defaultValue={action.item?.bought ?? today}
                />
              </label>
              <label>
                {t("食用期限（選填）", "Use-by date (optional)")}
                <input
                  name="useBy"
                  type="date"
                  defaultValue={action.item?.useBy ?? ""}
                />
              </label>
              <div className="home-actions">
                <button className="primary">
                  {t("儲存採買", "Save purchase")}
                </button>
                {action.item && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      if (action.item)
                        setAction({ type: "delete", item: action.item });
                      setNotice("");
                    }}
                  >
                    {t("刪除紀錄…", "Delete entry…")}
                  </button>
                )}
              </div>
            </form>
          )}
          {action.type === "used" && (
            <div className="space-y-3">
              <p>
                {t(
                  `將 ${local(action.item.food, t)} 移出庫存，保留採買紀錄。`,
                  `Remove ${local(action.item.food, t)} from stock and keep the purchase in your history.`,
                )}
              </p>
              <button
                className="primary"
                onClick={() =>
                  write(
                    data.pantry.map((item) =>
                      item.id === action.item.id
                        ? { ...item, done: today }
                        : item,
                    ),
                  )
                }
              >
                {t("確認用完", "Confirm used up")}
              </button>
            </div>
          )}
          {action.type === "delete" && (
            <div className="space-y-3">
              <p>
                {t(
                  `永久刪除 ${local(action.item.food, t)} 的採買紀錄，購物建議可能改變。已記下的剩食會保留。`,
                  `Permanently delete the purchase for ${local(action.item.food, t)}. Shopping suggestions may change. Existing waste entries stay in your log.`,
                )}
              </p>
              <div className="home-actions">
                <button className="secondary" onClick={close}>
                  {t("取消", "Cancel")}
                </button>
                <button
                  className="primary"
                  onClick={() =>
                    write(
                      data.pantry.filter((item) => item.id !== action.item.id),
                    )
                  }
                >
                  {t("確認刪除", "Confirm deletion")}
                </button>
              </div>
            </div>
          )}
          {action.type === "waste" && (
            <div className="space-y-3">
              <p>
                {t(
                  `整批 ${local(action.item.food, t)} 會移出庫存，採買紀錄會保留。若只丟掉一部分，請在本週頁面記錄重量。`,
                  `The full batch of ${local(action.item.food, t)} leaves stock and stays in purchase history. Log partial waste on This week.`,
                )}
              </p>
              <WasteLog
                {...props}
                from={action.item}
                save={(next) => {
                  if (!save(next)) return false;
                  close();
                  return true;
                }}
              />
            </div>
          )}
          {notice && (
            <p className="error mt-3" role="alert">
              {notice}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
