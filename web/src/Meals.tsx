import dishes from "./research/dishes.json";
import { useState } from "react";
import { Camera, Check, ChevronRight, Plus, Scale, Trash2 } from "lucide-react";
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
import { classify, fingerprint } from "./photo";
import { validListingTotals } from "./rescue-core";
import { Modal, Empty, num, weight, local, why, type View } from "./ui";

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
                "移除的菜已有秤重紀錄，請先在秤重站撤銷。",
                "A removed dish has weighings. Undo them in the weighing station first.",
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
        <label>
          {t("試行措施（選填）", "Intervention (optional)")}
          <input
            maxLength={100}
            value={m.action}
            placeholder={t("例：可選大小份", "e.g. Choice of portions")}
            onChange={(e) => set({ ...m, action: e.target.value })}
          />
        </label>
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
                  min="0"
                  value={gross || ""}
                  onChange={(e) => setGross(+e.target.value)}
                />
              </label>
              <label>
                {t("空容器 g", "Tare g")}
                <input
                  type="number"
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
export function Logs({ t, data, add, save }: View) {
  const [photo, setPhoto] = useState(false);
  if (!data.meals.length) return <Empty t={t} add={add} />;
  return (
    <>
      <section className="card">
        <div className="row mb-3">
          <h2>
            {t("午餐紀錄", "Lunch log")} · {data.meals.length}
          </h2>
          <button className="secondary" onClick={() => setPhoto(true)}>
            <Camera />
            {t("照片實驗室", "Photo lab")}
          </button>
        </div>
        <p>
          {t(
            "每個供餐日記錄一餐。點選紀錄可修改菜單和重量。",
            "One lunch per day. Select a row to edit the menu and weights.",
          )}
        </p>
        {data.meals.map((m) => {
          const s = totals([m]);
          return (
            <button key={m.id} className="entry" onClick={() => add(m)}>
              <div className="min-w-0">
                <b>
                  {m.date} · {m.people} {t("人", "diners")}
                </b>
                {m.pending && (
                  <span className="tag">{t("待秤重", "Not weighed")}</span>
                )}
                {m.short && (
                  <span className="tag">{t("缺餐", "Shortage")}</span>
                )}
                <p className="truncate">
                  {m.dishes.map((d) => local(d.name, t)).join(" · ")}
                </p>
                {m.action && <small>{local(m.action, t)}</small>}
              </div>
              <span className="ml-auto shrink-0 text-right">
                {m.pending ? (
                  "…"
                ) : (
                  <>
                    {weight(s.waste)}
                    <small className="block">
                      {num(s.per)} g / {t("人", "diner")}
                    </small>
                  </>
                )}
              </span>
              <ChevronRight />
            </button>
          );
        })}
      </section>
      {photo && (
        <PhotoLab t={t} data={data} save={save} close={() => setPhoto(false)} />
      )}
    </>
  );
}
function PhotoLab({
  data,
  t,
  save,
  close,
}: Pick<View, "data" | "t" | "save"> & { close: () => void }) {
  const [id, select] = useState(data.meals[0].id),
    [f, pick] = useState<number[]>([]),
    [msg, say] = useState(""),
    [label, setLabel] = useState("");
  const menu = data.meals.find((m) => m.id === id)!.dishes.map((d) => d.name);
  const { scores, clear } = classify(data.samples, f, menu);
  return (
    <Modal t={t} title={t("菜單照片實驗室", "Menu photo lab")} close={close}>
      <p>
        {t(
          "用不同菜色的單品照建立範例，再拍新照片比對。只存色彩分布，不存原圖。相似度並非準確率，請人工確認。",
          "Teach with single-dish photos, then compare a new one. Only color features are saved. Similarity is not accuracy. Verify manually.",
        )}
      </p>
      <label className="my-3">
        {t("比對菜單", "Menu")}
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value);
            setLabel("");
          }}
        >
          {data.meals.map((m) => (
            <option key={m.id} value={m.id}>
              {m.date}
            </option>
          ))}
        </select>
      </label>
      <p>
        {data.samples.length} / 500 {t("個範例", "examples")}
      </p>
      <input
        aria-label={t("餐點照片", "Photo")}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          e.target.value = "";
          say("");
          setLabel("");
          pick([]);
          try {
            pick(await fingerprint(file));
          } catch {
            say(
              t(
                "請使用小於 12 MB 的 JPG、PNG 或 WebP。",
                "Use JPG, PNG or WebP up to 12 MB.",
              ),
            );
          }
        }}
      />
      {f.length > 0 && (
        <>
          <h3 className="mt-4">
            {clear
              ? t("建議", "Suggestion") + " · " + local(scores[0].name, t)
              : t("樣本不足或相似，請手動選擇", "Uncertain or too few samples")}
          </h3>
          <p>
            {scores
              .slice(0, 3)
              .map((s) => local(s.name, t) + " " + num(s.score * 100) + "%")
              .join(" · ")}
          </p>
          <label className="my-3">
            {t("實際菜色", "Actual dish")}
            <select value={label} onChange={(e) => setLabel(e.target.value)}>
              <option value="">
                {t("未確認或不在菜單", "Unconfirmed / not listed")}
              </option>
              {menu.map((d) => (
                <option key={d} value={d}>
                  {local(d, t)}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary"
            disabled={!label || data.samples.length >= 500}
            onClick={() => {
              if (
                save({
                  ...data,
                  samples: [...data.samples, { name: label, features: f }],
                })
              ) {
                pick([]);
                say(t("範例已加入", "Example saved"));
              } else say(t("儲存失敗", "Save failed"));
            }}
          >
            {t("加入本機範例", "Save example")}
          </button>
        </>
      )}
      <p role="status">{msg}</p>
    </Modal>
  );
}
export function Feedback({ t, data, save, add }: View) {
  const [id, select] = useState(data.meals[0]?.id),
    [done, setDone] = useState(false),
    [failed, setFailed] = useState(false);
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
            {a.date}
          </option>
        ))}
      </select>
      <h2 className="mt-6">
        {done
          ? t("謝謝你的回饋！", "Thanks for sharing!")
          : t("這餐吃得怎麼樣？", "How was lunch?")}
      </h2>
      <p className="my-3">
        {m.dishes.map((d) => local(d.name, t)).join(" · ")}
      </p>
      {done ? (
        <button className="primary" onClick={() => setDone(false)}>
          <Check />
          {t("下一位", "Next diner")}
        </button>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-6">
          {reasons.map((r, i) => (
            <button
              className="choice"
              aria-label={why(t)[r]}
              key={r}
              onClick={() => vote(r)}
            >
              <span>{["🍚", "🥦", "⏰", "🍵", "💬", "✨"][i]}</span>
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
      <small>
        {t(
          "本機匿名計數，每人請選一項。",
          "Anonymous on this device. Choose once per diner.",
        )}{" "}
        · {sum(Object.values(m.votes))} {t("次回覆", "responses")}
      </small>
    </section>
  );
}
