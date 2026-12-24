import { useRef, useState } from "react";
import { day, type Pantry as Batch } from "../core";
import {
  discardedGrams,
  editPantry,
  remainingGrams,
  removePantryGrams,
  restoreLimit,
  restorePantry,
  unlinkedWaste,
  useFirst,
} from "../home-core";
import { Food } from "../pictures";
import {
  local,
  Modal,
  niceDate,
  useToday,
  weight,
  type T,
  type View,
} from "../ui";
import { foodInfo } from "./foods";
import { WasteLog } from "./WasteLog";

type Action =
  | { type: "edit"; item?: Batch }
  | { type: "used" | "waste" | "delete" | "restore"; item: Batch };

/** Days until a use-by date, so nobody has to count. */
function DaysLeft({ date, today, t }: { date: string; today: string; t: T }) {
  const left = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
  return (
    <span className={"tag " + (left < 0 ? "up" : left < 3 ? "soon" : "")}>
      {left < 0
        ? t("已過食用期限", "Past use-by date")
        : left === 0
          ? t("今天到期", "Use today")
          : left === 1
            ? t("明天到期", "1 day left")
            : t(`還有 ${left} 天`, `${left} days left`)}
    </span>
  );
}

export function Pantry(props: View) {
  const { t, data, save } = props;
  const [action, setAction] = useState<Action>();
  const [notice, setNotice] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const fallback = useRef<HTMLButtonElement>(null);
  function open(next: Action, button: HTMLButtonElement) {
    trigger.current = button;
    setAction(next);
  }
  const today = useToday();
  const active = useFirst(data.pantry);
  const closed = data.pantry
    .filter(({ done, left }) => done !== null || left === 0)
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
    requestAnimationFrame(() => {
      const button = trigger.current;
      (button?.isConnected ? button : fallback.current)?.focus();
    });
  };
  function write(pantry: Batch[], waste = data.waste) {
    if (save({ ...data, pantry, waste })) {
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
            ref={fallback}
            onClick={(event) => open({ type: "edit" }, event.currentTarget)}
          >
            {t("記錄採買", "Log a purchase")}
          </button>
        </div>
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
            <div className="home-food">
              <Food name={item.food} />
              <div>
                <b>{local(item.food, t)}</b> · {weight(remainingGrams(item))}
                <p>
                  {item.useBy ? (
                    <>
                      {t("食用期限", "Use by")}{" "}
                      <span className="whitespace-nowrap">
                        {niceDate(item.useBy, t, false)}
                      </span>
                    </>
                  ) : (
                    t("未填食用期限", "No use-by date")
                  )}
                </p>
              </div>
              {item.useBy && <DaysLeft date={item.useBy} today={today} t={t} />}
            </div>
            <div className="home-actions">
              <button
                className="secondary"
                onClick={(event) =>
                  open({ type: "used", item }, event.currentTarget)
                }
              >
                {t("用掉一些", "Log use")}
              </button>
              <button
                className="secondary"
                onClick={(event) =>
                  open({ type: "waste", item }, event.currentTarget)
                }
              >
                {t("丟掉一些", "Log discard")}
              </button>
              <button
                className="link"
                onClick={(event) =>
                  open({ type: "edit", item }, event.currentTarget)
                }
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
                <div className="home-actions">
                  {restoreLimit(item, data.waste) >= 1 ? (
                    <button
                      className="secondary"
                      onClick={(event) =>
                        open({ type: "restore", item }, event.currentTarget)
                      }
                    >
                      {t("移回庫存", "Return to pantry")}
                    </button>
                  ) : (
                    <span className="tag">
                      {t("全部已丟掉", "All thrown away")}
                    </span>
                  )}
                  <button
                    className="link"
                    onClick={(event) =>
                      open({ type: "edit", item }, event.currentTarget)
                    }
                  >
                    {t("編輯", "Edit")}
                  </button>
                </div>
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
              <li className="soft home-food" key={food}>
                <Food name={food} />
                <div>
                  <b>{t(zh, food)}</b>
                  <p>{t(idea[0], idea[1])}</p>
                </div>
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
                ? t("記錄用掉的重量", "Log amount used")
                : action.type === "waste"
                  ? t("記錄丟掉的重量", "Log amount discarded")
                  : action.type === "restore"
                    ? t("移回庫存", "Return to pantry")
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
                const editedLeft = form.get("left");
                const left =
                  editedLeft === null
                    ? (action.item?.left ?? null)
                    : action.item?.left === null &&
                        Number(editedLeft) === action.item.grams
                      ? null
                      : Number(editedLeft);
                if (
                  !name ||
                  !Number.isInteger(grams) ||
                  grams < 1 ||
                  grams > 100000000 ||
                  (left !== null &&
                    (!Number.isInteger(left) || left < 0 || left > grams)) ||
                  bought > (action.item?.done ?? today) ||
                  (useBy !== null && useBy < bought)
                ) {
                  setNotice(
                    t(
                      "請檢查食物、公克數及日期。食用期限不能早於採買日。",
                      "Check the food, grams and dates. Use-by must be on or after the purchase date.",
                    ),
                  );
                  return;
                }
                const isOpen = action.item && remainingGrams(action.item) > 0;
                const kept =
                  (isOpen ? (left ?? grams) : 0) +
                  (action.item
                    ? discardedGrams(data.waste, action.item.id)
                    : 0);
                if (
                  action.item &&
                  !editPantry(
                    action.item,
                    isOpen ? { grams, left: left ?? grams } : { grams },
                    data.waste,
                  )
                ) {
                  setNotice(
                    t(
                      `購買量不能少於剩餘加已丟掉的重量（${kept} 公克）。`,
                      `Purchased weight can’t be below what’s left plus what was thrown away (${kept} g).`,
                    ),
                  );
                  return;
                }
                const linked = data.waste.filter(
                  (entry) => action.item && entry.batch === action.item.id,
                );
                if (linked.some((entry) => entry.date < bought)) {
                  setNotice(
                    t(
                      "採買日不能晚於這批食物的剩食紀錄。",
                      "The purchase date can’t be after waste already logged from it.",
                    ),
                  );
                  return;
                }
                const row = {
                  id: action.item?.id ?? crypto.randomUUID(),
                  food: foodInfo(name)?.food ?? name,
                  grams,
                  left,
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
                  // Waste from this purchase is the same food.
                  data.waste.map((entry) =>
                    linked.includes(entry)
                      ? { ...entry, food: row.food }
                      : entry,
                  ),
                );
              }}
            >
              {action.item && (
                <p className="soft">
                  {t(
                    "儲存會更正原始採買紀錄，並更新購物建議。改名時，從這批扣掉的剩食也會一起改名，重量不變。",
                    "Saving corrects the original purchase and updates shopping suggestions. Renaming it also renames waste taken from it. Weights stay the same.",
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
                {t("購買重量（公克）", "Purchased weight (grams)")}
                <input
                  name="grams"
                  type="number"
                  required
                  min="1"
                  max="100000000"
                  defaultValue={action.item?.grams}
                />
              </label>
              {action.item && remainingGrams(action.item) > 0 && (
                <label>
                  {t("剩餘重量（公克）", "Remaining weight (grams)")}
                  <input
                    name="left"
                    type="number"
                    required
                    min="1"
                    max="100000000"
                    defaultValue={remainingGrams(action.item)}
                  />
                </label>
              )}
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
          {(action.type === "used" || action.type === "restore") && (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                const grams = Number(
                  new FormData(event.currentTarget).get("grams"),
                );
                const batch = action.item;
                const updated =
                  action.type === "used"
                    ? removePantryGrams(batch, grams, today)
                    : restorePantry(batch, grams, data.waste);
                if (!updated) {
                  setNotice(
                    action.type === "restore"
                      ? t(
                          `請填 1 至 ${restoreLimit(batch, data.waste)} 公克的整數。丟掉的部分不能移回。`,
                          `Enter 1 to ${restoreLimit(batch, data.waste)} whole grams. Anything thrown away can’t come back.`,
                        )
                      : t(
                          "請填寫有效的整數公克數。",
                          "Enter a valid weight in whole grams.",
                        ),
                  );
                  return;
                }
                write(
                  data.pantry.map((item) =>
                    item.id === updated.id ? updated : item,
                  ),
                );
              }}
            >
              <p>
                {action.type === "used"
                  ? t(
                      `${local(action.item.food, t)} 尚有 ${weight(remainingGrams(action.item))}。`,
                      `${weight(remainingGrams(action.item))} of ${local(action.item.food, t)} still in stock.`,
                    )
                  : unlinkedWaste(action.item, data.waste)
                    ? t(
                        `填入實際還在的重量，最多 ${restoreLimit(action.item, data.waste)} 公克。有些同名的剩食沒有記下是哪一批，請自行扣除後再填。剩食紀錄會保留。`,
                        `Enter what is really still there, up to ${restoreLimit(action.item, data.waste)} g. Some waste with this name isn’t linked to a purchase, so subtract it yourself if it came from here. Waste entries are kept.`,
                      )
                    : t(
                        `填入實際移回庫存的重量，最多 ${restoreLimit(action.item, data.waste)} 公克；已丟掉的不能移回。剩食紀錄會保留。`,
                        `Enter the amount returning to stock, up to ${restoreLimit(action.item, data.waste)} g. What was thrown away can’t come back. Waste entries are kept.`,
                      )}
              </p>
              <label>
                {action.type === "used"
                  ? t("用掉的公克數", "Grams used")
                  : t("移回的公克數", "Grams returned")}
                <input
                  name="grams"
                  type="number"
                  required
                  min="1"
                  max={
                    action.type === "used"
                      ? remainingGrams(action.item)
                      : restoreLimit(action.item, data.waste)
                  }
                  defaultValue={
                    action.type === "used"
                      ? remainingGrams(action.item)
                      : undefined
                  }
                />
              </label>
              <button className="primary">
                {action.type === "used"
                  ? t("儲存用量", "Save amount used")
                  : t("確認移回", "Confirm return")}
              </button>
            </form>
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
                  `${local(action.item.food, t)} 尚有 ${weight(remainingGrams(action.item))}。請填實際丟掉的重量。`,
                  `${weight(remainingGrams(action.item))} of ${local(action.item.food, t)} still in stock. Enter the amount discarded.`,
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
