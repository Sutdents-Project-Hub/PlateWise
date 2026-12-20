import { useLayoutEffect, useRef, useState } from "react";
import { day, ordered, sum, type Reading, type Meal } from "./core";
import { Empty, local, weight, type View } from "./ui";
import { apply, readings, unmatched, replaceWeight } from "./station/apply";
import {
  available,
  detector,
  listen,
  type Unit,
  type Input,
} from "./station/scale";
import { ModelPanel } from "./vision/ModelPanel";
import { Camera, type Recognise } from "./station/Camera";

type Props = View & { recognise?: Recognise };
export function Station(props: Props) {
  const meals = ordered(props.data.meals);
  const [id, select] = useState("");
  const [confirmed, confirmDate] = useState("");
  const meal = meals.find((m) => m.id === id) ?? meals[0];
  if (!meal) return <Empty {...props} />;
  const { t } = props;
  const past = meal.date !== day();
  const ready = !past || confirmed === meal.date;
  return (
    <div className="duo">
      <section className="card space-y-4">
        <label>
          {props.t("午餐", "Lunch")}
          <select
            className="min-h-14!"
            value={meal.id}
            onChange={(e) => {
              select(e.target.value);
              confirmDate("");
            }}
          >
            {meals.map((m) => (
              <option value={m.id} key={m.id}>
                {m.date}
              </option>
            ))}
          </select>
        </label>
        {past && (
          <div className="hint flex-wrap">
            <strong>
              {t("非今日午餐", "Not today’s lunch")} · {meal.date}
            </strong>
            {!ready && (
              <>
                <button
                  className="primary"
                  onClick={() => confirmDate(meal.date)}
                >
                  {t("確認使用此日期", "Confirm this date")}
                </button>
                {!meals.some((m) => m.date === day()) && (
                  <button className="secondary" onClick={() => props.add()}>
                    {t("新增今日午餐", "Log today’s lunch")}
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {ready && (
          <Session
            key={JSON.stringify([
              meal.id,
              props.simulated,
              meal.dishes.map((d) => d.name),
            ])}
            {...props}
            meal={meal}
          />
        )}
      </section>
      {ready && (
        <Totals
          key={JSON.stringify([meal.id, props.simulated])}
          {...props}
          meal={meal}
        />
      )}
    </div>
  );
}

function Session({
  data,
  t,
  save,
  simulated,
  meal,
  recognise,
}: Props & { meal: Meal }) {
  const [kind, change] = useState<Reading["kind"]>("plate");
  const [dish, pick] = useState(meal.dishes[0].name);
  const [source, switchTo] = useState<Reading["source"]>("manual");
  const [unit, setUnit] = useState<Unit>("");
  const [invalid, reject] = useState<{
    line: string;
    needsUnit: boolean;
  } | null>(null);
  const baseline = useRef(0);
  const waitingSince = useRef<number | null>(null);
  const [overdue, markOverdue] = useState(false);
  const [stale, markStale] = useState(false);
  const [sessionIds, track] = useState(new Set<string>());
  const [dropped, drop] = useState<number | null>(null);
  const [baud, rate] = useState("9600");
  const [connection, connect] = useState<"off" | "pending" | "on">("off");
  const port = useRef<AbortController | null>(null);
  const [gross, show] = useState<number | null>(null);
  const [offset, zero] = useState(0);
  const [manual, type] = useState("");
  const [message, say] = useState("");
  const language = t("中", "en");
  useLayoutEffect(() => say(""), [language]);
  const [armed, arm] = useState(false);
  const detect = useRef<ReturnType<typeof detector> | null>(null);
  const handler = useRef<(sample: Input, now: number) => void>(() => {});
  const lastSample = useRef(-Infinity);
  const [stable, settled] = useState(false);
  const rows = readings(data, meal.id, dish, kind);
  const last = rows.at(-1);
  const recorded = sum(
    rows.filter((r) => sessionIds.has(r.id)).map((r) => r.grams),
  );
  useLayoutEffect(() => {
    if (connection !== "on") return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      markStale(now - lastSample.current > 4500);
      markOverdue(
        waitingSince.current !== null && now - waitingSince.current > 4500,
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [connection]);
  const error = t(
    "未儲存，請檢查空間或重新整理。",
    "Not saved. Check storage or reload.",
  );
  const menu = meal.dishes.map((d) => d.name);
  function reset() {
    detect.current = null;
    waitingSince.current = null;
    markOverdue(false);
    track(new Set());
    drop(null);
    reject(null);
    markStale(false);
    arm(false);
    zero(0);
    show(null);
    settled(false);
    type("");
    say("");
  }
  function choose(name: string) {
    if (name !== dish) {
      reset();
      pick(name);
    }
  }
  function record(grams: number, from: Reading["source"]) {
    if (
      !Number.isInteger(grams) ||
      grams < 1 ||
      grams > 1e8 ||
      (from === "simulated" && !simulated)
    )
      return;
    const row = {
      id: crypto.randomUUID(),
      meal: meal.id,
      dish,
      kind,
      grams,
      source: from,
      at: new Date().toISOString(),
    };
    if (save({ ...data, readings: [...data.readings, row] })) {
      track((ids) => new Set(ids).add(row.id));
      say(
        local(dish, t) +
          " · " +
          weight(grams) +
          " · " +
          t(
            "已記錄第 " + (rows.length + 1) + " 次",
            "Saved weighing " + (rows.length + 1),
          ),
      );
      type("");
    } else {
      reset();
      say(error);
    }
  }
  function receive(input: Input, now: number) {
    if (input.source !== source) return;
    if (source === "manual") {
      record(input.grams - offset, source);
      return;
    }
    lastSample.current = now;
    markStale(false);
    reject(null);
    settled(input.stable);
    show(input.grams);
    const grams = detect.current?.(input, now);
    if (grams === null) {
      reset();
      say(t("容器已移除，請重新歸零。", "Bin removed. Tare again."));
    } else if (grams) {
      baseline.current += grams;
      waitingSince.current = null;
      markOverdue(false);
      record(grams, source);
    } else if (source === "scale" && detect.current) {
      if (input.grams > baseline.current + 5) waitingSince.current ??= now;
      else {
        waitingSince.current = null;
        markOverdue(false);
      }
    }
  }
  useLayoutEffect(() => {
    handler.current = receive;
  });
  useLayoutEffect(() => () => port.current?.abort(), []);
  function disconnect() {
    port.current?.abort();
    connect("off");
    reset();
  }
  async function start() {
    const control = new AbortController();
    port.current = control;
    connect("pending");
    say("");
    try {
      await listen(
        Number(baud),
        control.signal,
        (sample) => handler.current(sample, performance.now()),
        () => {
          lastSample.current = performance.now();
          connect("on");
        },
        unit,
        (line, needsUnit) => {
          reset();
          reject({ line, needsUnit });
        },
      );
    } catch {
      /* End of stream and permission errors both require reconnecting. */
    }
    if (!control.signal.aborted) {
      disconnect();
      say(
        t(
          "未連線。請檢查權限、傳輸速率與連接線。",
          "Disconnected. Check permission, baud rate and cable.",
        ),
      );
    }
  }
  const clock = useRef(0);
  function simulate(grams: number) {
    for (let i = 0; i < 8; i++)
      receive(
        { grams, stable: true, source: "simulated" },
        (clock.current += 200),
      );
  }
  const raw = source === "manual" ? Number(manual) : (gross ?? 0);
  const valid =
    source === "manual"
      ? /^\d{1,9}$/.test(manual) && raw <= 1e8
      : source === "simulated" || stable;
  const tare = () => {
    if (source === "scale" && performance.now() - lastSample.current > 3000) {
      say(t("請等待新讀值", "Wait for a fresh sample"));
      return;
    }
    zero(raw);
    drop(null);
    track(new Set());
    baseline.current = raw;
    waitingSince.current = null;
    markOverdue(false);
    detect.current = detector(raw, (g) => {
      baseline.current = g;
      drop(g - raw);
    });
    arm(true);
    type("");
    say(t("已歸零", "Tared"));
  };
  const sources = {
    manual: t("手動", "Manual"),
    scale: t("電子秤", "USB scale"),
    simulated: t("模擬秤", "Simulated"),
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(["plate", "unserved"] as const).map((k) => (
          <button
            className="secondary min-h-14!"
            aria-pressed={kind === k}
            key={k}
            onClick={() => {
              if (k !== kind) {
                reset();
                change(k);
              }
            }}
          >
            {k === "plate"
              ? t("餐盤剩食", "Plate waste")
              : t("供餐剩餘", "Unserved")}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {menu.map((name) => (
          <button
            className="secondary min-h-16!"
            key={name}
            aria-pressed={name === dish}
            onClick={() => choose(name)}
          >
            {local(name, t)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {(["manual", "scale", "simulated"] as const).map((s) =>
          s === "simulated" && !simulated ? null : (
            <button
              key={s}
              className="secondary grow px-2! whitespace-nowrap"
              aria-pressed={source === s}
              onClick={() => {
                if (source !== s) {
                  disconnect();
                  switchTo(s);
                }
              }}
            >
              {sources[s]}
            </button>
          ),
        )}
      </div>
      {source === "scale" && (
        <>
          <p className="text-sm">
            {t(
              "尚未實測硬體。需支援 Web Serial 的瀏覽器與連續 ASCII 資料，若資料沒有單位，請先指定。",
              "Hardware untested. Requires Web Serial and continuous ASCII lines. Choose a unit first for unitless scales.",
            )}
          </p>
          {!available ? (
            <p className="error">
              {t(
                "瀏覽器不支援，請手動輸入。",
                "Unsupported browser. Use manual entry.",
              )}
            </p>
          ) : (
            <>
              <label>
                {t("無單位讀值的單位", "Unit for bare numbers")}
                <select
                  className="min-h-12!"
                  disabled={connection !== "off"}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as Unit)}
                >
                  <option value="">
                    {t("僅接受附單位讀值", "Require unit on scale")}
                  </option>
                  {["g", "kg", "lb", "oz"].map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
              {invalid && (
                <p role="alert" className="error">
                  {invalid.needsUnit
                    ? t("請斷線並選擇單位", "Disconnect and choose a unit")
                    : t(
                        "格式不支援，請檢查傳輸速率或手動輸入",
                        "Unsupported format. Check baud rate or enter manually",
                      )}{" "}
                  · <code>{invalid.line}</code>
                </p>
              )}
              {stale && (
                <p className="error" role="alert">
                  {t(
                    "未收到有效重量，請檢查電子秤。",
                    "No fresh weight. Check the scale.",
                  )}
                </p>
              )}
              <label>
                {t("傳輸速率", "Baud rate")}
                <input
                  type="number"
                  min="300"
                  max="921600"
                  value={baud}
                  disabled={connection !== "off"}
                  onChange={(e) => rate(e.target.value)}
                />
              </label>
              <button
                className="secondary"
                disabled={
                  !Number.isInteger(+baud) || +baud < 300 || +baud > 921600
                }
                onClick={connection === "off" ? start : disconnect}
              >
                {connection === "off"
                  ? t("連接電子秤", "Connect scale")
                  : connection === "pending"
                    ? t("取消", "Cancel")
                    : t("中斷連線", "Disconnect")}
              </button>
            </>
          )}
        </>
      )}
      <div className="rounded-2xl bg-green-50 p-4 space-y-3">
        {source === "manual" ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (valid && raw > offset)
                receive(
                  { grams: raw, source, stable: true },
                  performance.now(),
                );
            }}
          >
            <label>
              {t("含容器總重 (g)", "Gross weight (g)")}
              <input
                inputMode="numeric"
                value={manual}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="secondary"
                disabled={!valid}
                onClick={tare}
              >
                {t("容器歸零", "Tare")}
              </button>
              <button
                className="primary flex-1"
                disabled={!valid || raw <= offset}
              >
                {t("記錄淨重", "Record net")}{" "}
                {valid && raw > offset ? weight(raw - offset) : ""}
              </button>
            </div>
            {manual && (!valid || raw <= offset) && (
              <p className="error">
                {t(
                  "請輸入大於容器重量的整數克數，最多一億克。",
                  "Enter whole grams above tare, up to 100,000,000.",
                )}
              </p>
            )}
          </form>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                {t("秤上淨重", "Net on scale")}
                <br />
                <strong className="text-2xl">
                  {gross === null && source === "scale"
                    ? "…"
                    : weight(raw - offset)}
                </strong>
              </div>
              <div>
                {t("本次已記錄", "Recorded since tare")}
                <br />
                <strong className="text-2xl">{weight(recorded)}</strong>
              </div>
            </div>
            {overdue && (
              <p role="alert" className="error">
                {t(
                  "這次加重尚未記錄，請讓秤穩定或改用手動輸入。",
                  "This addition is still unrecorded. Let the scale settle or use manual entry.",
                )}
              </p>
            )}
            {armed && raw - offset !== recorded && (
              <p className="error" role="status">
                {t(
                  "淨重與紀錄不同。若未移除食物，請核對讀值。",
                  "Weights differ. Check readings if no food was removed.",
                )}
              </p>
            )}
            {dropped !== null && (
              <p role="status">
                {t("重量減少，已重設基準", "Weight decreased. New baseline")} ·{" "}
                {weight(dropped)}
              </p>
            )}
            <div>
              <button
                className="secondary"
                disabled={!valid || stale}
                onClick={tare}
              >
                {t("歸零並開始", "Tare & start")}
              </button>
            </div>
            {source === "simulated" && (
              <div className="flex flex-wrap gap-2">
                {[50, 120, 0].map((g) => (
                  <button
                    key={g}
                    className="primary flex-1 px-2! min-h-14!"
                    disabled={!armed}
                    onClick={() => simulate(g ? raw + g : offset)}
                  >
                    {g ? "+" + weight(g) : t("移除", "Remove")}
                  </button>
                ))}
              </div>
            )}
            <p className="text-sm">
              {armed
                ? t("自動記錄中", "Auto capture on")
                : t(
                    "放上空容器，歸零後開始。",
                    "Tare an empty container to begin.",
                  )}
            </p>
          </>
        )}
        <p className="text-sm">
          {t("容器重量", "Tare")} · {weight(offset)}
        </p>
        <p role="status" aria-atomic="true" className="font-bold">
          {message}
        </p>
        <button
          className="secondary"
          disabled={!last}
          onClick={() => {
            if (last)
              say(
                save({
                  ...data,
                  readings: data.readings.filter((r) => r.id !== last.id),
                })
                  ? t(
                      "已撤銷，午餐欄位未變更。",
                      "Undone. Lunch values unchanged.",
                    )
                  : error,
              );
          }}
        >
          {t("撤銷上次秤重", "Undo last")} {last && weight(last.grams)}
        </button>
      </div>
      {source !== "manual" && (
        <p className="text-sm">
          {t(
            "規則偵測每次至少增加 10 克，至少 3 筆穩定達 1.2 秒。可累加或移除至零。快速連倒可能合併，慢倒可能漏記或分段。換桶請先停止或斷線，再歸零。",
            "Rule-based capture needs a rise of 10 g and at least 3 steady samples over 1.2 s. Add in steps or remove to zero. Fast additions can merge. Slow pours may split or be missed. Disconnect before changing bins, then tare again.",
          )}
        </p>
      )}
      {recognise && (
        <div className="space-y-2">
          <h3>{t("菜名建議（選填）", "Dish suggestions (optional)")}</h3>
          <p>
            {t(
              "只比對支援的菜單品項。略過下載仍可偵測餐盤及手動選菜。",
              "Matches supported menu items only. Skip the model to detect trays and select dishes manually.",
            )}
          </p>
          <ModelPanel t={t} />
        </div>
      )}
      <Camera t={t} recognise={recognise} menu={menu} choose={choose} />
    </>
  );
}

function Totals({ meal, data, save, t, simulated }: View & { meal: Meal }) {
  const [message, say] = useState("");
  const language = t("中", "en");
  useLayoutEffect(() => say(""), [language]);
  const [receipts, setReceipts] = useState<
    Record<string, { before: number; pending: boolean; ids: string }>
  >({});
  const labels = {
    plate: t("餐盤剩食", "Plate waste"),
    unserved: t("供餐剩餘", "Unserved"),
  };
  const orphans = unmatched(data, meal.id);
  const fields = meal.dishes.flatMap((d) =>
    (["plate", "unserved"] as const).map((kind) => {
      const id = JSON.stringify([d.name, kind]);
      const rows = readings(data, meal.id, d.name, kind);
      const total = sum(rows.map((r) => r.grams));
      const ids = JSON.stringify(rows.map((r) => r.id));
      const receipt = receipts[id];
      const different = d[kind] !== total;
      const checked = receipt?.ids === ids && !different;
      return {
        id,
        d,
        kind,
        rows,
        total,
        ids,
        receipt,
        different,
        checked,
        title: local(d.name, t) + " · " + labels[kind],
      };
    }),
  );
  const missing = fields.filter((f) => !f.checked);
  const failed = t(
    "未儲存，請檢查空間或重新整理。",
    "Not saved. Check storage or reload.",
  );
  return (
    <section className="card space-y-4 self-start">
      <h2>{t("秤重總計", "Station totals")}</h2>
      <p>
        {t(
          "套用會取代午餐重量並保留讀值。復原與零值確認只在此餐畫面有效。",
          "Apply replaces lunch weights and keeps readings. Undo and zero confirmations last while this lunch stays open.",
        )}
      </p>
      {orphans.length > 0 && (
        <div className="error">
          <strong>{t("找不到對應菜色", "Unmatched readings")}</strong>
          {orphans.map((r) => (
            <p key={r.id}>
              {local(r.dish, t)} · {labels[r.kind]} · {weight(r.grams)} ·{" "}
              {new Date(r.at).toLocaleString(
                language === "en" ? "en-US" : "zh-TW",
              )}
            </p>
          ))}
        </div>
      )}
      {meal.pending && (
        <div className="space-y-2">
          <strong>{t("待秤午餐", "Weighing pending")}</strong>
          {missing.length > 0 && (
            <p>
              {t("尚待確認", "Still needed")} ·{" "}
              {missing.map((f) => f.title).join(" / ")}
            </p>
          )}
          <button
            className="primary min-h-12!"
            disabled={!!missing.length || !!orphans.length}
            onClick={() => {
              const next = {
                ...data,
                meals: data.meals.map((m) =>
                  m.id === meal.id ? { ...m, pending: false } : m,
                ),
              };
              say(save(next) ? t("這餐已秤完", "Weighing complete") : failed);
            }}
          >
            {t("這餐已秤完", "Finish weighing this lunch")}
          </button>
        </div>
      )}
      <p role="status">{message}</p>
      {fields.map(
        ({
          id,
          d,
          kind,
          rows,
          total,
          ids,
          receipt,
          different,
          checked,
          title,
        }) => {
          const action = (undo: boolean) => {
            const amount = undo && receipt ? receipt.before : total;
            const next =
              !undo && rows.length
                ? apply(data, meal.id, d.name, kind, simulated)
                : replaceWeight(
                    data,
                    meal.id,
                    d.name,
                    kind,
                    amount,
                    undo && receipt?.pending,
                  );
            if (typeof next === "string") {
              say(
                {
                  empty: t("沒有讀值", "No readings"),
                  prepared: t(
                    "餐盤剩食加上供餐剩餘超過備餐量。",
                    "Plate waste plus unserved exceeds prepared food.",
                  ),
                  rescue: t(
                    "供餐剩餘不足以涵蓋餘食媒合登記量。",
                    "Unserved would fall below the amount listed in Rescue.",
                  ),
                  simulated: t(
                    "正式紀錄不能套用模擬讀值。",
                    "Simulated weights cannot be applied to live records.",
                  ),
                }[next],
              );
              return;
            }
            if (
              d[kind] !== amount &&
              !window.confirm(
                meal.date +
                  " · " +
                  title +
                  "\n" +
                  t("確認午餐重量？", "Confirm lunch weight?") +
                  " " +
                  weight(d[kind]) +
                  " → " +
                  weight(amount),
              )
            )
              return;
            if (!save(next)) {
              say(failed);
              return;
            }
            const copy = { ...receipts };
            if (undo) delete copy[id];
            else
              copy[id] = {
                before: receipt && !different ? receipt.before : d[kind],
                pending: meal.pending,
                ids,
              };
            setReceipts(copy);
            say(
              title +
                " · " +
                (undo ? t("已復原", "Restored") : t("已確認", "Confirmed")),
            );
          };
          const label = rows.length
            ? t("套用", "Apply")
            : t("確認為 0", "Confirm zero");
          return (
            <div
              key={id}
              className="border-t border-gray-200 pt-3 space-y-2 text-sm"
            >
              <strong>{title}</strong>
              <div>
                {t("秤重", "Station")} · <b>{weight(total)}</b> ({rows.length}{" "}
                {t("次", "weighed")})
              </div>
              <div>
                {t("午餐", "Lunch")} · {weight(d[kind])}
              </div>
              {different && (
                <p className={rows.length || receipt ? "error" : "text-sm"}>
                  {t("午餐與秤重不一致", "Lunch and station differ")}
                </p>
              )}
              {(["manual", "scale", "simulated"] as const).map((s) => {
                const grams = sum(
                  rows.filter((r) => r.source === s).map((r) => r.grams),
                );
                return grams ? (
                  <div key={s}>
                    {
                      {
                        manual: t("手動", "Manual"),
                        scale: t("實測", "Measured"),
                        simulated: t("模擬", "Simulated"),
                      }[s]
                    }{" "}
                    · {weight(grams)}
                  </div>
                ) : null;
              })}
              <div className="flex flex-wrap gap-2">
                {(rows.length > 0 || meal.pending) && (
                  <button
                    className="secondary min-h-12!"
                    aria-label={label + " " + title}
                    disabled={checked}
                    onClick={() => action(false)}
                  >
                    {checked ? t("已確認", "Confirmed") : label}
                  </button>
                )}
                {receipt && (
                  <button
                    className="secondary min-h-12!"
                    aria-label={t("復原套用", "Undo apply") + " " + title}
                    onClick={() => action(true)}
                  >
                    {t("復原套用", "Undo apply")} · {weight(receipt.before)}
                  </button>
                )}
              </div>
            </div>
          );
        },
      )}
    </section>
  );
}
