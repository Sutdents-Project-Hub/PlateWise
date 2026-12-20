import { useLayoutEffect, useRef, useState } from "react";
import { day, key, ordered, sum, type Reading, type Meal } from "./core";
import { Empty, local, weight, type View } from "./ui";
import {
  apply,
  confirmed as receiptFor,
  readings,
  replaceWeight,
  unmatched,
  type Receipt,
} from "./station/apply";
import {
  available,
  detector,
  listen,
  type Unit,
  type Input,
  type Step,
} from "./station/scale";
import { ModelPanel } from "./vision/ModelPanel";
import { Camera, type Recognise } from "./station/Camera";

type Props = View & { recognise?: Recognise };
type Target = { meal: string; dish: string; kind: Reading["kind"] };
type Question = Target & {
  id: string;
  run: string;
  grams: number;
  source: Reading["source"];
};
type Stop = Target & {
  reason: "check" | "moved" | "removed" | "lines" | "save" | "link" | "unsaved";
};
type Desk = {
  questions: Question[];
  stop: Stop | null;
  receipts: Record<string, Receipt>;
};
type Shared = { desk: Desk; update: (change: (desk: Desk) => Desk) => void };

// Open questions, stops and undo values survive page changes and reloads in
// this tab. They are working notes, not lunch records.
function useDesk(name: string): Shared {
  const [desk, show] = useState<Desk>(() => {
    const empty = { questions: [], stop: null, receipts: {} };
    try {
      const saved: Desk = {
        ...empty,
        ...JSON.parse(sessionStorage.getItem(name) ?? "{}"),
      };
      // The scale was not followed in between, so nobody can confirm the bin.
      return saved.stop?.reason === "check"
        ? { ...saved, stop: { ...saved.stop, reason: "moved" } }
        : saved;
    } catch {
      return empty;
    }
  });
  const latest = useRef(desk);
  const [update] = useState(() => (change: (desk: Desk) => Desk) => {
    latest.current = change(latest.current);
    try {
      sessionStorage.setItem(name, JSON.stringify(latest.current));
    } catch {
      /* The notes stay on screen until the page closes. */
    }
    show(latest.current);
  });
  return { desk, update };
}

export function Station(props: Props) {
  return <StationDesk key={String(props.simulated)} {...props} />;
}
function StationDesk(props: Props) {
  const shared = useDesk(
    "platewise-station-" + (props.simulated ? "demo" : "live"),
  );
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
            {...shared}
            meal={meal}
          />
        )}
      </section>
      {ready && (
        <Totals
          key={JSON.stringify([meal.id, props.simulated])}
          {...props}
          {...shared}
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
  desk,
  update,
}: Props & Shared & { meal: Meal }) {
  const [kind, change] = useState<Reading["kind"]>("plate");
  const [dish, pick] = useState(meal.dishes[0].name);
  const [source, switchTo] = useState<Reading["source"]>("manual");
  const [unit, setUnit] = useState<Unit>("");
  const [invalid, reject] = useState<{
    line: string;
    needsUnit: boolean;
  } | null>(null);
  const run = useRef("");
  const [skipped, skip] = useState(0);
  const [booked, book] = useState(0);
  const waitingSince = useRef<number | null>(null);
  const [overdue, markOverdue] = useState(false);
  const [stale, markStale] = useState(false);
  const [sessionIds, track] = useState(new Set<string>());
  const [out, takeOut] = useState(0);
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
  const [assisted, assist] = useState(false);
  const detect = useRef<ReturnType<typeof detector> | null>(null);
  const handler = useRef<{
    receive: (sample: Input, now: number) => void;
    unreadable: (line: string, needsUnit: boolean) => void;
    lost: () => void;
    leave: () => void;
  }>(null!);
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
    book(0);
    takeOut(0);
    skip(0);
    reject(null);
    markStale(false);
    arm(false);
    zero(0);
    show(null);
    settled(false);
    type("");
    say("");
  }
  // Only a new tare clears this warning.
  const warn = (reason: Stop["reason"]) =>
    update((d) => ({ ...d, stop: { meal: meal.id, dish, kind, reason } }));
  function halt(reason: Stop["reason"]) {
    reset();
    warn(reason);
  }
  // Leaving must not hide weight that is on the scale but not yet saved.
  function leave() {
    if (detect.current?.view().checking) warn("moved");
    else if (waitingSince.current !== null) warn("unsaved");
    detect.current = null;
  }
  function choose(name: string) {
    if (name !== dish) {
      leave();
      reset();
      pick(name);
    }
  }
  function record(
    list: number[],
    from: Reading["source"],
    target: Target = { meal: meal.id, dish, kind },
    live = true,
  ) {
    if (
      !list.every((g) => Number.isInteger(g) && g >= 1 && g <= 1e8) ||
      (from === "simulated" && !simulated)
    )
      return false;
    const added = list.map((grams) => ({
      ...target,
      id: crypto.randomUUID(),
      grams,
      source: from,
      at: new Date().toISOString(),
    }));
    if (!save({ ...data, readings: [...data.readings, ...added] })) {
      if (detect.current) halt("save");
      else reset();
      say(error);
      return false;
    }
    if (live) {
      track((ids) => new Set([...ids, ...added.map((r) => r.id)]));
      book((g) => g + sum(list));
    }
    const count =
      readings(data, target.meal, target.dish, target.kind).length +
      added.length;
    say(
      local(target.dish, t) +
        " · " +
        weight(sum(list)) +
        " · " +
        t("已記錄第 " + count + " 次", "Saved weighing " + count),
    );
    type("");
    return true;
  }
  // Mirror the questions of the running detector into the shared notes.
  function sync() {
    const bin = detect.current?.view();
    if (!bin) return;
    takeOut(bin.out);
    const mine = desk.questions.filter((q) => q.run === run.current);
    if (
      mine.length === bin.asks.length &&
      mine.every((q, i) => q.id === bin.asks[i].id)
    )
      return;
    update((d) => ({
      ...d,
      questions: [
        ...d.questions.filter((q) => q.run !== run.current),
        ...bin.asks.map((a) => ({
          ...a,
          ...(d.questions.find((q) => q.id === a.id) ?? {
            meal: meal.id,
            dish,
            kind,
            source,
            run: run.current,
          }),
        })),
      ],
    }));
  }
  function follow(step: Step) {
    if (step.add.length && !record(step.add, source)) return;
    sync();
    if (step.event === "check") warn("check");
    else if (step.event) halt(step.event);
  }
  function answer(question: Question, back: boolean) {
    const live = question.run === run.current ? detect.current : null;
    const add = live
      ? live.answer(question.id, back)
      : back
        ? []
        : [question.grams];
    // A dish renamed since then goes to the dish selected now.
    const target = {
      meal: question.meal,
      dish: menu.some((name) => key(name) === key(question.dish))
        ? question.dish
        : dish,
      kind: question.kind,
    };
    if (add.length && !record(add, question.source, target, !!live)) return;
    if (live) sync();
    else
      update((d) => ({
        ...d,
        questions: d.questions.filter((q) => q.id !== question.id),
      }));
  }
  function discard() {
    const add = detect.current?.discard() ?? [];
    if (!add.length || record(add, source)) sync();
  }
  function sameBin() {
    const add = detect.current?.sameBin() ?? [];
    if (add.length && !record(add, source)) return;
    update((d) => ({ ...d, stop: null }));
    sync();
  }
  function receive(input: Input, now: number) {
    if (input.source !== source) return;
    if (source === "manual") {
      record([input.grams - offset], source);
      return;
    }
    lastSample.current = now;
    markStale(false);
    reject(null);
    settled(input.stable);
    show(input.grams);
    const bin = detect.current;
    if (!bin) return;
    follow(bin.push(input, now));
    const view = detect.current?.view();
    if (view && !view.checking && view.unrecorded(input.grams))
      waitingSince.current ??= now;
    else {
      waitingSince.current = null;
      markOverdue(false);
    }
  }
  function unreadable(line: string, needsUnit: boolean) {
    if (detect.current) {
      skip((n) => n + 1);
      const step = detect.current.skip(performance.now());
      follow(step);
      if (!step.event) return;
    }
    reject({ line, needsUnit });
  }
  function lost() {
    const armed = !!detect.current;
    disconnect();
    if (armed) warn("link");
    say(
      t(
        "未連線。請檢查權限、傳輸速率與連接線。",
        "Disconnected. Check permission, baud rate and cable.",
      ),
    );
  }
  useLayoutEffect(() => {
    handler.current = { receive, unreadable, lost, leave };
  });
  useLayoutEffect(
    () => () => {
      port.current?.abort();
      handler.current.leave();
    },
    [],
  );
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
        (sample) => handler.current.receive(sample, performance.now()),
        () => {
          lastSample.current = performance.now();
          connect("on");
        },
        unit,
        (line, needsUnit) => handler.current.unreadable(line, needsUnit),
      );
    } catch {
      /* End of stream and permission errors both require reconnecting. */
    }
    if (!control.signal.aborted) handler.current.lost();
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
    takeOut(0);
    skip(0);
    track(new Set());
    book(0);
    waitingSince.current = null;
    markOverdue(false);
    run.current = crypto.randomUUID();
    detect.current = source === "manual" ? null : detector(raw);
    update((d) => ({ ...d, stop: null }));
    arm(true);
    type("");
    say(t("已歸零", "Tared"));
  };
  const sources = {
    manual: t("手動", "Manual"),
    scale: t("電子秤", "USB scale"),
    simulated: t("模擬秤", "Simulated"),
  };
  const { stop } = desk;
  const checking = stop?.reason === "check";
  const questions = desk.questions.filter((q) => q.meal === meal.id);
  const kinds = {
    plate: t("餐盤剩食", "Plate waste"),
    unserved: t("供餐剩餘", "Unserved"),
  };
  const reasons = {
    check: "",
    moved: t("桶子可能被移動過", "The bin may have moved"),
    removed: t("容器已移除", "Bin removed"),
    lines: t("連續多行無法辨識", "Several unreadable lines"),
    save: t("無法儲存", "Could not save"),
    link: t("電子秤已斷線", "Scale disconnected"),
    unsaved: t("有重量還沒記錄", "A weight was not recorded"),
  };
  const name = (x: Target) => local(x.dish, t) + " · " + kinds[x.kind];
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
                leave();
                reset();
                change(k);
              }
            }}
          >
            {kinds[k]}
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
                  leave();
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
                onClick={() => {
                  if (connection === "off") void start();
                  else {
                    leave();
                    disconnect();
                  }
                }}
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
      {stop && (
        <div
          role="alert"
          className="space-y-2 rounded-2xl border border-red-300 bg-red-50 p-3"
        >
          {checking ? (
            <>
              <p className="error">
                <strong>{t("還是同一個桶嗎？", "Same bin?")}</strong>{" "}
                {t(
                  "桶子可能被移動過，重量先不記錄。",
                  "The bin may have moved. Weights are on hold.",
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="secondary flex-1" onClick={sameBin}>
                  {t("同一個桶", "Same bin")}
                </button>
                <button
                  className="secondary flex-1"
                  onClick={() => halt("moved")}
                >
                  {t("已換桶", "Bin changed")}
                </button>
              </div>
            </>
          ) : (
            <p className="error">
              <strong>
                {t("已停止記錄", "Recording stopped")} · {reasons[stop.reason]}
              </strong>
              <br />
              {name(stop)}
              <br />
              {t(
                "請手動補記漏掉的重量，再重新歸零。",
                "Enter any missed weight manually, then tare again.",
              )}
            </p>
          )}
        </div>
      )}
      {questions.map((q) => (
        <div
          key={q.id}
          role="alert"
          className="space-y-2 rounded-2xl border border-red-300 bg-red-50 p-3"
        >
          <p className="error">
            <strong>
              {t("放回還是新增？", "Put back or new?")} +{weight(q.grams)}
            </strong>
            <br />
            {name(q)}
          </p>
          <div className="flex flex-wrap gap-2">
            {[true, false].map((back) => {
              const label = back
                ? t("放回", "Put back")
                : t("新增", "New food");
              return (
                <button
                  key={label}
                  className="secondary flex-1"
                  aria-label={label + " " + weight(q.grams)}
                  disabled={checking}
                  onClick={() => answer(q, back)}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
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
            {armed && booked !== recorded && (
              <p role="status">
                {t(
                  "有秤重已撤銷，淨重與紀錄不同。",
                  "A weighing was undone, so the weights differ.",
                )}
              </p>
            )}
            {out > 0 && (
              <div
                role="alert"
                className="space-y-2 rounded-2xl border border-red-300 bg-red-50 p-3"
              >
                <p className="error">
                  <strong>
                    {t("重量減少", "Weight dropped")} {weight(out)}
                  </strong>
                  <br />
                  {t(
                    "若是手壓到秤，請撤銷上次秤重。",
                    "If a hand pressed the scale, undo the last weighing.",
                  )}
                </p>
                <button
                  className="secondary"
                  disabled={checking}
                  onClick={discard}
                >
                  {t("不會放回", "Not coming back")}
                </button>
              </div>
            )}
            {skipped > 0 && (
              <p className="text-sm">
                {t(
                  "已略過 " + skipped + " 行無法辨識的資料",
                  "Unreadable lines skipped: " + skipped,
                )}
              </p>
            )}
            <div>
              <button
                className="secondary"
                disabled={!valid || stale || checking}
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
            "每次至少加 10 克（粗刻度秤要超過一格），並穩定 1.2 秒。快速連倒可能合併，慢倒可能分段或漏記。1 秒內換成等重食物會看不出來。換桶後請重新歸零。",
            "Add at least 10 g at a time, or more than one division on a coarse scale, and let it settle for 1.2 s. Fast additions can merge. Slow pours may split or be missed. Food swapped for equal weight within a second goes unnoticed. Tare again after changing bins.",
          )}
        </p>
      )}
      {/* Closing the section also stops the camera. */}
      <details onToggle={(e) => assist(e.currentTarget.open)}>
        <summary>{t("相機輔助（選填）", "Camera assist (optional)")}</summary>
        {assisted && (
          <div className="space-y-3 pt-2">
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
          </div>
        )}
      </details>
    </>
  );
}

function Totals({
  meal,
  data,
  save,
  t,
  simulated,
  desk,
  update,
}: View & Shared & { meal: Meal }) {
  const [message, say] = useState("");
  const language = t("中", "en");
  useLayoutEffect(() => say(""), [language]);
  const blocked =
    desk.questions.some((q) => q.meal === meal.id) ||
    (desk.stop?.reason === "check" && desk.stop.meal === meal.id);
  const labels = {
    plate: t("餐盤剩食", "Plate waste"),
    unserved: t("供餐剩餘", "Unserved"),
  };
  const orphans = unmatched(data, meal.id);
  const fields = meal.dishes.flatMap((d) =>
    (["plate", "unserved"] as const).map((kind) => {
      const id = JSON.stringify([meal.id, d.name, kind]);
      const rows = readings(data, meal.id, d.name, kind);
      const total = sum(rows.map((r) => r.grams));
      const ids = JSON.stringify(rows.map((r) => r.id));
      const saved = desk.receipts[id];
      // A lunch edited elsewhere has nothing here left to undo.
      const receipt = saved?.after === d[kind] ? saved : undefined;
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
  // A finished lunch only needs the dishes that were weighed here.
  const shown = meal.pending
    ? fields
    : fields.filter((f) => f.rows.length || f.receipt);
  const rest = fields.filter((f) => !shown.includes(f));
  const failed = t(
    "未儲存，請檢查空間或重新整理。",
    "Not saved. Check storage or reload.",
  );
  return (
    <section className="card space-y-4 self-start">
      <h2>{t("秤重總計", "Station totals")}</h2>
      <p>
        {t(
          "套用會取代午餐重量並保留讀值。關閉分頁前都能復原。",
          "Apply replaces lunch weights and keeps readings. You can undo until this tab closes.",
        )}
      </p>
      {blocked && (
        <p className="error">
          {t(
            "請先回答秤重區的問題，才能套用。",
            "Answer the open weighing question before applying.",
          )}
        </p>
      )}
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
            disabled={blocked || !!missing.length || !!orphans.length}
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
      {shown.map(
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
            update((desk) => {
              const receipts = { ...desk.receipts };
              if (undo) delete receipts[id];
              else
                receipts[id] = receiptFor(
                  receipts[id],
                  d[kind],
                  amount,
                  !!meal.pending,
                  ids,
                );
              return { ...desk, receipts };
            });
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
              {different && (rows.length > 0 || receipt || meal.pending) && (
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
                    disabled={checked || blocked}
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
      {rest.length > 0 && (
        <details className="border-t border-gray-200">
          <summary>
            {t("未在這裡秤重", "Not weighed here")} · {rest.length}
          </summary>
          {rest.map((f) => (
            <div key={f.id} className="row text-sm py-1.5">
              <span>{f.title}</span>
              <b>{weight(f.d[f.kind])}</b>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
