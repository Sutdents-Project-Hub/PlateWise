import { useState } from "react";
import { ArrowRight, BellRing, Check, Store } from "lucide-react";
import { day, key, type Visit } from "./core";
import { Food } from "./pictures";
import { local, Modal, niceDate, type View } from "./ui";
import { recentDining } from "./home-core";
type Assistant = typeof import("./vision/PhotoAssist").PhotoAssist;
const blank = () => ({
  food: "",
  people: 1,
  orders: 1,
  left: 0,
  date: day(),
  note: "",
});
export function Dining({ t, data, save }: View) {
  const [PhotoAssist, setAssist] = useState<Assistant>();
  const [loading, setLoading] = useState(false);
  const [assistError, setAssistError] = useState(false);
  async function openAssist() {
    setLoading(true);
    setAssistError(false);
    say("");
    try {
      const mod = await import("./vision/PhotoAssist");
      setAssist(() => mod.PhotoAssist);
    } catch {
      setAssistError(true);
    } finally {
      setLoading(false);
    }
  }
  const [shop, setShop] = useState(data.visits[0]?.shop ?? ""),
    [form, setForm] = useState(blank),
    [msg, say] = useState("");
  const shops = [
    ...new Map(data.visits.map((v) => [key(v.shop), v.shop])).values(),
  ];
  const history = data.visits.filter((v) => key(v.shop) === key(shop));
  const today = day();
  const recent = recentDining(data.visits, shop, today);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const leftover = (percent: number) =>
    t(`剩下 ${percent}%`, `${percent}% left`);
  const change = (s: string) => {
    setShop(s);
    say("");
    setForm(blank());
  };
  const counts = (v: Visit) =>
    v.people + t(" 人 · ", " diners · ") + v.orders + t(" 份", " orders");
  return (
    <>
      <section className="card">
        <label>
          {t("今天去哪裡吃？", "Where are you eating?")}
          <input
            placeholder={t("店名與分店", "Restaurant and branch")}
            value={local(shop, t)}
            maxLength={60}
            onChange={(e) => {
              const name = e.target.value;
              setShop(shops.find((s) => local(s, t) === name) ?? name);
              say("");
            }}
          />
        </label>
        <div className="flex gap-2 flex-wrap my-3">
          {shops.map((s) => (
            <button
              className="secondary"
              key={s}
              aria-pressed={key(s) === key(shop)}
              onClick={() => change(s)}
            >
              <Store />
              {local(s, t)}
            </button>
          ))}
          <button className="link" onClick={() => change("")}>
            {t("新店家", "New restaurant")}
          </button>
        </div>
        {history.length > 0 && (
          <p className="text-sm mb-2">
            {t(
              `本分店近 28 天（${niceDate(recent.start, t, false)} 起），每道餐點以最後一次為準。`,
              `Latest visit per dish at this branch in the past 28 days (since ${niceDate(recent.start, t, false)}).`,
            )}
          </p>
        )}
        {recent.reminders.map((v) => (
          <div className="hint mb-2" key={v.id}>
            <Food name={v.food} />
            <div>
              <b>
                <BellRing className="inline" />{" "}
                {t("點餐前提醒", "Before you order")} · {local(v.food, t)}
              </b>
              <div>
                {niceDate(v.date, t)} · {counts(v)} · {leftover(v.left)}
              </div>
              {v.note && <div>{local(v.note, t)}</div>}
              <button
                type="button"
                className="link"
                onClick={() => {
                  setForm({
                    ...blank(),
                    food: v.food,
                    people: v.people,
                    orders: v.orders,
                  });
                  say("");
                  document.getElementById("dish")?.focus();
                }}
              >
                {t("再點這道", "Log this dish again")}
                <ArrowRight aria-hidden="true" />
              </button>
              <p>
                {t(
                  "人數相近時，可考慮先點小份或分食。",
                  "For a similar group, consider sharing or ordering small.",
                )}
              </p>
            </div>
          </div>
        ))}
        {!recent.reminders.length && recent.recent && (
          <p>
            <Check className="inline" />
            {t(
              "最近各道餐點都吃完了。",
              "No leftovers on the latest order of each dish.",
            )}
          </p>
        )}
        <small>
          {t(
            "選同一分店時提醒，不追蹤位置。請在個人裝置使用。",
            "Reminders appear when you select a branch. No location tracking. Use on a personal device.",
          )}
        </small>
      </section>
      {PhotoAssist && (
        <Modal
          t={t}
          close={() => setAssist(undefined)}
          title={t("照片輔助", "Photo assist")}
        >
          <PhotoAssist
            t={t}
            menu={[]}
            onPick={({ dish, share }) => {
              setForm((prev) => ({
                ...prev,
                food: dish ? local(dish, t) : prev.food,
                left: share === null ? prev.left : Math.round(100 * share),
              }));
              setAssist(undefined);
              say(
                t(
                  "已帶入估算，請確認後再儲存。",
                  "Estimate filled in. Check it before saving.",
                ),
              );
            }}
          />
        </Modal>
      )}
      <div className="duo">
        <form
          className="card space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!shop.trim() || !form.food.trim())
              return say(t("請填店名和餐點", "Enter a restaurant and dish."));
            if (
              save({
                ...data,
                visits: [
                  { ...form, shop, id: crypto.randomUUID() },
                  ...data.visits,
                ],
              })
            ) {
              setForm(blank());
              say(t("已儲存，提醒已更新。", "Saved. Reminders updated."));
            } else say(t("儲存失敗", "Save failed"));
          }}
        >
          <h2>{t("餐後紀錄", "After your meal")}</h2>
          <button
            type="button"
            className="secondary"
            disabled={loading}
            onClick={openAssist}
          >
            {loading
              ? t("載入中", "Loading…")
              : t("用照片估算（選填）", "Estimate from photos (optional)")}
          </button>
          {assistError && (
            <p className="error" role="alert">
              {t(
                "無法載入照片輔助，請手動填寫，或重新連線後重試。",
                "Photo assist unavailable. Enter the values manually or reconnect and retry.",
              )}
            </p>
          )}
          <label>
            {t("餐點", "Dish")}
            <input
              required
              id="dish"
              list="past"
              maxLength={60}
              value={form.food}
              onChange={(e) => setForm({ ...form, food: e.target.value })}
            />
          </label>
          <datalist id="past">
            {[...new Set(history.map((v) => v.food))].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </datalist>
          <div className="grid grid-cols-2 gap-3">
            {(["people", "orders"] as const).map((k, i) => (
              <label key={k}>
                {i ? t("點了幾份", "Orders") : t("用餐人數", "Diners")}
                <input
                  type="number"
                  required
                  min="1"
                  max="50000"
                  value={form[k] || ""}
                  onChange={(e) => setForm({ ...form, [k]: +e.target.value })}
                />
              </label>
            ))}
          </div>
          <label>
            {t("剩食比例", "Left over")} · {form.left}%
            <input
              type="range"
              min="0"
              step="1"
              max="100"
              value={form.left}
              onChange={(e) => setForm({ ...form, left: +e.target.value })}
            />
          </label>
          <label>
            {t("用餐日期", "Date")}
            <input
              type="date"
              value={form.date}
              max={day()}
              required
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
          </label>
          <label>
            {t("下次提醒自己（選填）", "Note for next time (optional)")}
            <input
              maxLength={100}
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
            />
          </label>
          <button className="primary">{t("儲存外食", "Save visit")}</button>
          <p role="status">{msg}</p>
        </form>
        <section className="card">
          <h2 className="mb-3" tabIndex={-1}>
            {t("本店紀錄", "At this restaurant")}
          </h2>
          {!history.length && (
            <p>
              {t(
                "先選店家或記錄第一餐。",
                "Select a restaurant or log your first meal.",
              )}
            </p>
          )}
          {history.map((v) => (
            <div className="pair" key={v.id}>
              <div className="home-food">
                <Food name={v.food} />
                <div>
                  <b>{local(v.food, t)}</b>
                  <p>
                    {niceDate(v.date, t)} · {counts(v)}
                  </p>
                </div>
              </div>
              <div className="home-actions">
                <span className="tag">{leftover(v.left)}</span>
                <button
                  className="link"
                  onClick={(event) => {
                    if (
                      !window.confirm(
                        t(
                          `刪除 ${niceDate(v.date, t)} 的 ${local(v.food, t)} 外食紀錄？`,
                          `Delete the ${local(v.food, t)} visit from ${niceDate(v.date, t)}?`,
                        ),
                      )
                    )
                      return;
                    const heading = event.currentTarget
                      .closest("section")
                      ?.querySelector("h2");
                    const saved = save({
                      ...data,
                      visits: data.visits.filter(({ id }) => id !== v.id),
                    });
                    setDeleteFailed(!saved);
                    if (saved) heading?.focus();
                  }}
                >
                  {t("刪除外食紀錄", "Delete visit")}
                </button>
              </div>
            </div>
          ))}
          {deleteFailed && (
            <p className="error" role="alert">
              {t(
                "刪除失敗，請再試一次。",
                "Could not delete the visit. Try again.",
              )}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
