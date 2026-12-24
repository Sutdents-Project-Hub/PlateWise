import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, ArrowRight, Check, Undo2 } from "lucide-react";
import { day, ordered, sum, type Reading, type Meal, type Space } from "./core";
import {
  Empty,
  Modal,
  local,
  niceDate,
  weight,
  type Page,
  type View,
} from "./ui";
import { KindIcon } from "./kinds";
import { Food, Scene } from "./pictures";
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
  steady,
  type Unit,
  type Input,
  type Step,
} from "./station/scale";
import { ModelPanel } from "./vision/ModelPanel";
import { Camera, type Recognise } from "./station/Camera";

import {
  readNotes,
  receiptKey,
  removeNotes,
  SETTLE,
  settling,
  subscribe,
  writeNote,
  type Note,
  type Target,
} from "./station/notes";
type Props = View & {
  recognise?: Recognise;
  go?: (page: Page, jump?: boolean) => void;
};
type Desk = { receipts: Record<string, Receipt> };
type Shared = {
  notes: Note[];
  desk: Desk;
  update: (change: (desk: Desk) => Desk) => void;
  // A USB scale that has not settled blocks applying. The state drives the
  // page, the function answers for this exact moment.
  moving: boolean;
  markMoving: (moving: boolean) => void;
  movingNow: RefObject<() => boolean>;
};
function useDesk(demo: boolean): Shared {
  const name = receiptKey(demo);
  const [notes, setNotes] = useState(() => readNotes(demo));
  const [moving, markMoving] = useState(false);
  const movingNow = useRef(() => false);
  const [desk, show] = useState<Desk>(() => {
    try {
      return {
        receipts:
          JSON.parse(sessionStorage.getItem(name) ?? "{}").receipts ?? {},
      };
    } catch {
      return { receipts: {} };
    }
  });
  useLayoutEffect(
    () =>
      subscribe(demo, (reset) => {
        setNotes(readNotes(demo));
        if (reset) show({ receipts: {} });
      }),
    [demo],
  );
  function update(change: (desk: Desk) => Desk) {
    const next = change(desk);
    try {
      sessionStorage.setItem(name, JSON.stringify(next));
    } catch {
      /* Keep in memory. */
    }
    show(next);
  }
  return { notes, desk, update, moving, markMoving, movingNow };
}

export function Station(props: Props) {
  return <StationDesk key={String(props.simulated)} {...props} />;
}
function StationDesk(props: Props) {
  const shared = useDesk(props.simulated);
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
        <label className="flex! items-center gap-3">
          <span className="shrink-0">{props.t("午餐", "Lunch")}</span>
          <select
            className="mt-0! grow"
            value={meal.id}
            onChange={(e) => {
              select(e.target.value);
              confirmDate("");
            }}
          >
            {meals.map((m) => (
              <option value={m.id} key={m.id}>
                {niceDate(m.date, t)}
              </option>
            ))}
          </select>
        </label>
        {past && (
          <div className="hint flex-wrap">
            <strong>
              {t("非今日午餐", "Not today’s lunch")} · {niceDate(meal.date, t)}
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
  notes,
  desk,
  markMoving,
  movingNow,
}: Props & Shared & { meal: Meal }) {
  const [kind, change] = useState<Reading["kind"]>("plate");
  const [dish, pick] = useState(meal.dishes[0].name);
  const [source, switchTo] = useState<Reading["source"]>("manual");
  const [unit, setUnit] = useState<Unit>("");
  const [invalid, reject] = useState<{
    line: string;
    needsUnit: boolean;
  } | null>(null);
  const [division, setDivision] = useState(1);
  const pending = useRef<Note | null>(null);
  // Warnings from this weighing station. Taring clears only these.
  const mine = useRef(new Set<string>());
  const [skipped, skip] = useState(0);
  const [booked, book] = useState(0);
  const waitingSince = useRef<number | null>(null);
  const [overdue, markOverdue] = useState(false);
  const [stale, markStale] = useState(false);
  const [sessionIds, track] = useState(new Set<string>());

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
  // Tare and Finish both wait for a fresh, still reading.
  const [waiting, wait] = useState<"tare" | "finish" | null>(null);
  const hold = useRef<{
    goal: "tare" | "finish";
    since: number;
    still: ReturnType<typeof steady>;
  } | null>(null);
  const handler = useRef<{
    receive: (sample: Input, now: number) => void;
    unreadable: (line: string, needsUnit: boolean) => void;
    lost: () => void;
    tick: (now: number) => void;
    leave: () => void;
  }>(null!);
  const lastSample = useRef(-Infinity);
  const [stable, settled] = useState(false);
  const rows = readings(data, meal.id, dish, kind);
  const last = rows.at(-1);
  const lunchRows = data.readings.filter((r) => r.meal === meal.id);
  const recorded = sum(
    rows.filter((r) => sessionIds.has(r.id)).map((r) => r.grams),
  );
  useLayoutEffect(() => {
    if (connection !== "on") return;
    const timer = window.setInterval(() => {
      const now = performance.now();
      handler.current.tick(now);
      markMoving(movingNow.current());
      markStale(now - lastSample.current > 4500);
      markOverdue(
        waitingSince.current !== null && now - waitingSince.current > 4500,
      );
    }, 500);
    return () => window.clearInterval(timer);
  }, [connection, markMoving, movingNow]);
  const error = t(
    "未儲存，請檢查空間或重新整理。",
    "Not saved. Check storage or reload.",
  );
  const menu = meal.dishes.map((d) => d.name);
  function reset() {
    detect.current = null;
    markMoving(false);
    hold.current = null;
    wait(null);
    waitingSince.current = null;
    markOverdue(false);
    track(new Set());
    book(0);
    pending.current = null;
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
  const target = { meal: meal.id, dish, kind };
  // Someone reviewed this unsaved weight in another tab.
  useLayoutEffect(() => {
    const own = pending.current;
    if (detect.current && own && !notes.some((n) => n.id === own.id)) {
      reset();
      say(
        t(
          "已在另一個分頁處理，這裡停止記錄。請重新歸零。",
          "Handled in another tab, so recording stopped here. Tare again.",
        ),
      );
    }
  }, [notes]);
  // Show another tab's unsaved weight once it has had time to settle.
  const [, refresh] = useState(0);
  useLayoutEffect(() => {
    if (!notes.some((n) => settling(n))) return;
    const timer = window.setTimeout(() => refresh((n) => n + 1), SETTLE);
    return () => window.clearTimeout(timer);
  }, [notes]);
  // Ending without Finish: warn unless the last reading can be trusted.
  function leave() {
    if (
      source === "scale" &&
      detect.current?.view().unsure(performance.now()) &&
      !pending.current
    )
      warn("link");
    reset();
  }
  function warn(reason: Note["reason"]) {
    const note = {
      ...target,
      id: crypto.randomUUID(),
      reason,
      at: Date.now(),
    };
    mine.current.add(note.id);
    writeNote(simulated, note);
    return note;
  }
  function halt(reason: Note["reason"]) {
    const early = pending.current;
    warn(reason);
    if (early) removeNotes(simulated, [early.id]);
    reset();
  }
  function choose(name: string) {
    if (name !== dish) {
      leave();
      pick(name);
    }
  }
  function record(list: number[], from: Reading["source"]) {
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
    track((ids) => new Set([...ids, ...added.map((r) => r.id)]));
    book((g) => g + sum(list));
    const count =
      readings(data, target.meal, target.dish, target.kind).length +
      added.length;
    say(
      local(target.dish, t) +
        " · " +
        weight(sum(list)) +
        " · " +
        t("已記錄第 " + count + " 筆", "Saved entry " + count),
    );
    type("");
    return true;
  }
  function follow(step: Step) {
    if (step.event) halt(step.event);
    else if (step.add.length && !record(step.add, source) && detect.current)
      halt("save");
  }
  function tick(now: number) {
    if (detect.current) follow(detect.current.tick(now));
    expire(now);
  }
  // Give up on a tare or finish that never held still.
  function expire(now: number) {
    if (!hold.current || now - hold.current.since < 10000) return false;
    if (hold.current.goal === "finish") {
      halt("unsaved");
      return true;
    }
    reset();
    say(
      t(
        "秤還沒穩定，沒有歸零。請再試一次。",
        "The scale didn’t settle, so it wasn’t tared. Try again.",
      ),
    );
    return true;
  }
  function begin(empty: number, now: number) {
    reset();
    zero(empty);
    show(empty);
    if (source !== "manual")
      detect.current = detector(empty, source === "scale" ? division : 1, now);
    removeNotes(
      simulated,
      readNotes(simulated)
        .filter(
          (n) =>
            mine.current.has(n.id) &&
            n.meal === meal.id &&
            n.dish === dish &&
            n.kind === kind,
        )
        .map((n) => n.id),
    );
    arm(true);
    say(t("已歸零", "Tared"));
  }
  function finish() {
    // Unrecorded weight keeps its warning instead.
    const clean = !pending.current;
    reset();
    if (clean)
      say(
        t(
          "已完成，可以拿走容器。",
          "Finished. You can take the container off.",
        ),
      );
  }
  function request(goal: "tare" | "finish") {
    if (source !== "scale")
      return goal === "finish" ? finish() : begin(raw, clock.current);
    if (goal === "tare") leave();
    // No fresh reading can confirm the weight, so warn at once.
    else if (performance.now() - lastSample.current > 3000) return halt("link");
    say("");
    hold.current = {
      goal,
      since: performance.now(),
      still: steady(division),
    };
    wait(goal);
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
    if (expire(now)) return;
    const held = hold.current?.still.push(input, now) ?? null;
    if (held !== null && hold.current?.goal === "tare") return begin(held, now);
    const bin = detect.current;
    if (!bin) return;
    follow(bin.push(input, now));
    markMoving(movingNow.current());
    const view = detect.current?.view();
    if (!view) return;
    if (view.unrecorded(input.grams)) {
      waitingSince.current ??= now;
      pending.current ??= warn("unsaved");
    } else if (pending.current) {
      removeNotes(simulated, [pending.current.id]);
      pending.current = null;
      waitingSince.current = null;
      markOverdue(false);
    }
    // Still holds the same object unless the step above stopped recording.
    if (held !== null && hold.current?.goal === "finish") finish();
  }
  function unreadable(line: string, needsUnit: boolean) {
    hold.current?.still.clear();
    if (detect.current) {
      skip((n) => n + 1);
      const step = detect.current.skip(performance.now());
      follow(step);
      if (!step.event) return;
    }
    reject({ line, needsUnit });
  }
  function lost() {
    if (detect.current) halt("link");
    disconnect();
    say(
      t(
        "未連線。請檢查權限、傳輸速率與連接線。",
        "Disconnected. Check permission, baud rate and cable.",
      ),
    );
  }
  useLayoutEffect(() => {
    handler.current = { receive, unreadable, lost, tick, leave };
    movingNow.current = () =>
      source === "scale" && !!detect.current?.view().moving(performance.now());
  });
  useLayoutEffect(() => {
    // Reloading or closing the tab skips React's cleanup.
    const hide = () => handler.current.leave();
    window.addEventListener("pagehide", hide);
    return () => {
      window.removeEventListener("pagehide", hide);
      port.current?.abort();
      hide();
    };
  }, []);
  function disconnect() {
    port.current?.abort();
    connect("off");
    leave();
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
  const typed = useRef<HTMLInputElement>(null);
  // Some buttons leave once used. Keyboard users go back to the weight field.
  const stay = (button: HTMLElement) => {
    if (document.activeElement === button)
      requestAnimationFrame(() => {
        if (!button.isConnected) typed.current?.focus();
      });
  };
  const tare = () => {
    if (source === "scale" && performance.now() - lastSample.current > 3000)
      return say(t("請等待新讀值", "Wait for a fresh sample"));
    request("tare");
  };
  const sources = {
    manual: t("手動", "Manual"),
    scale: t("電子秤", "USB scale"),
    simulated: t("模擬秤", "Simulated"),
  };
  const kinds = {
    plate: t("餐盤剩食", "Plate waste"),
    unserved: t("未供應", "Unserved"),
  };
  const reasons = {
    dropped: t("重量減少", "Weight dropped"),
    moved: t("桶子可能被移動過", "The bin may have moved"),
    removed: t("容器已移除", "Bin removed"),
    lines: t("連續多行無法辨識", "Several unreadable lines"),
    save: t("無法儲存", "Could not save"),
    link: t(
      "電子秤中斷，最後的重量無法確認",
      "Scale went silent, last weight unconfirmed",
    ),
    unsaved: t(
      "有重量還沒記錄，請等秤穩定或檢查刻度。",
      "Weight not recorded. Let the scale settle or check the division.",
    ),
  };
  // No reading and no confirmed zero means unknown, not zero.
  const weighed = (k: Reading["kind"]) => {
    const known = meal.dishes.flatMap((d) => {
      const rows = readings(data, meal.id, d.name, k);
      if (rows.length) return [sum(rows.map((r) => r.grams))];
      // A weight kept from an import counts although it has no reading.
      const receipt = desk.receipts[JSON.stringify([meal.id, d.name, k])];
      return receipt?.ids === "[]" && receipt.after === d[k] ? [d[k]] : [];
    });
    return known.length
      ? { grams: sum(known), partial: known.length < meal.dishes.length }
      : null;
  };
  const totals = { plate: weighed("plate"), unserved: weighed("unserved") };
  const shownTotal = (total: ReturnType<typeof weighed>) =>
    total
      ? weight(total.grams) +
        (total.partial ? t("（部分菜色）", " (some dishes)") : "")
      : t("尚未登記", "not logged yet");
  const undo = last && (
    <button
      type="button"
      className="secondary"
      onClick={(e) => {
        stay(e.currentTarget);
        say(
          save({
            ...data,
            readings: data.readings.filter((r) => r.id !== last.id),
          })
            ? t("已撤銷，午餐欄位未變更。", "Undone. Lunch values unchanged.")
            : error,
        );
      }}
    >
      <Undo2 aria-hidden="true" />
      {t("撤銷上一筆", "Undo last")} {weight(last.grams)}
    </button>
  );
  const name = (x: Target) => local(x.dish, t) + " · " + kinds[x.kind];
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {(["plate", "unserved"] as const).map((k) => (
          <button
            className={"secondary kindButton " + k}
            aria-pressed={kind === k}
            key={k}
            onClick={() => {
              if (k !== kind) {
                leave();
                change(k);
              }
            }}
          >
            <KindIcon kind={k} />
            <span>
              {kinds[k]}{" "}
              <small>
                {k === "plate"
                  ? t("盤子裡沒吃完", "Left on plates")
                  : t("鍋裡沒打出去", "Left in the pot")}
              </small>
            </span>
          </button>
        ))}
      </div>
      <div className="tiles">
        {menu.map((name) => {
          const done = readings(data, meal.id, name, kind);
          return (
            <button
              className="secondary tile"
              key={name}
              aria-pressed={name === dish}
              onClick={() => choose(name)}
            >
              <Food name={name} />
              <span>{local(name, t)}</span>
              {done.length > 0 && (
                <small>
                  <Check aria-hidden="true" />
                  {weight(sum(done.map((r) => r.grams)))}
                </small>
              )}
            </button>
          );
        })}
      </div>
      {notes
        .filter((n) => n.meal === meal.id)
        .map((n) => {
          const current = n.id === pending.current?.id;
          if (!mine.current.has(n.id) && settling(n)) return null;
          if (current && !overdue) return null;
          return (
            <div
              key={n.id}
              role="alert"
              className="space-y-2 rounded-2xl border border-[var(--alert)] bg-[var(--alert-soft)] p-3"
            >
              <p className="error">
                <strong>
                  {name(n)} · {reasons[n.reason]}
                </strong>
                <br />
                {n.reason !== "unsaved" &&
                  t("已停止記錄。", "Recording stopped. ")}
                {n.reason === "dropped"
                  ? t(
                      "若手壓到秤，先撤銷上次秤重。若拿走食物，請更正紀錄。再重新歸零。",
                      "If you pressed the scale, undo the last weighing. If you removed food, correct the record. Then tare again.",
                    )
                  : t(
                      "請核對並手動補記，再重新歸零。",
                      "Check the record, enter missing weights manually, then tare again.",
                    )}
              </p>
              <button
                className="secondary"
                onClick={() => {
                  if (current) reset();
                  removeNotes(simulated, [n.id]);
                }}
              >
                {t("已核對", "Reviewed")}
              </button>
            </div>
          );
        })}
      <div className={"kindPanel space-y-3 " + kind}>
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
            <label className="scale">
              <Food name={dish} />
              <i aria-hidden="true" />
              <span>
                {offset
                  ? t("含容器總重 (g)", "Weight with container (g)")
                  : t("重量 (g)", "Weight (g)")}
              </span>
              <input
                ref={typed}
                inputMode="numeric"
                autoComplete="off"
                placeholder="0"
                value={manual}
                onChange={(e) => type(e.target.value)}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                className="primary w-full whitespace-nowrap"
                disabled={!valid || raw <= offset}
              >
                {t("記錄", "Record")}{" "}
                {valid && raw > offset ? weight(raw - offset) : ""}
              </button>
              {valid && (
                <button
                  type="button"
                  className="secondary"
                  onClick={(e) => {
                    stay(e.currentTarget);
                    tare();
                  }}
                >
                  {t("設為空容器重", "Set as empty container")}
                </button>
              )}
              {undo}
            </div>
            {manual && (!valid || raw <= offset) && (
              <p className="error">
                {t(
                  "請輸入大於容器重量的整數公克數，最多一億公克。",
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
                <strong className="text-xl">
                  {gross === null && source === "scale"
                    ? "…"
                    : weight(raw - offset)}
                </strong>
              </div>
              <div>
                {t("本次已記錄", "Recorded")}
                <br />
                <strong className="text-xl">{weight(recorded)}</strong>
              </div>
            </div>
            {armed && booked !== recorded && (
              <p role="status">
                {t(
                  "有秤重已撤銷，淨重與紀錄不同。",
                  "A weighing was undone, so the weights differ.",
                )}
              </p>
            )}
            {skipped > 0 && (
              <p className="text-sm">
                {t(
                  "已略過 " + skipped + " 行無法辨識的資料",
                  "Unreadable lines skipped: " + skipped,
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className="secondary"
                disabled={!valid || stale || !!waiting}
                onClick={tare}
              >
                {t("歸零並開始", "Tare & start")}
              </button>
              {armed && (
                <button
                  className="secondary"
                  disabled={waiting === "finish"}
                  onClick={() => request("finish")}
                >
                  {t("完成秤重", "Finish weighing")}
                </button>
              )}
            </div>
            {source === "simulated" && (
              <div className="flex flex-wrap gap-2">
                {[1500, 1200, 0].map((g) => (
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
              {waiting
                ? t(
                    "確認重量中，請先不要動容器。",
                    "Checking the weight. Leave the container still.",
                  )
                : armed
                  ? t(
                      "自動記錄中。拿走容器前先按「完成秤重」。",
                      "Recording. Press Finish weighing before you take the container off.",
                    )
                  : t(
                      "放上空容器，歸零後開始。",
                      "Tare an empty container to begin.",
                    )}
            </p>
          </>
        )}
        {(source !== "manual" || offset > 0) && (
          <p className="text-sm">
            {t("容器重量", "Container")} · {weight(offset)}
          </p>
        )}
        <p role="status" aria-atomic="true" className="font-bold">
          {message}
        </p>
        {(totals.plate !== null || totals.unserved !== null) && (
          <p className="text-sm" data-testid="weighed-totals">
            {t("這餐已登記的合計", "Logged for this lunch")} ·{" "}
            {t("餐盤剩食", "Plate waste")} <b>{shownTotal(totals.plate)}</b>
            {" · "}
            {t("未供應", "Unserved")} <b>{shownTotal(totals.unserved)}</b>
            {lunchRows.some((r) => r.source === "simulated") &&
              " · " + t("含模擬讀值", "includes simulated readings")}
          </p>
        )}
        {lunchRows.length > 0 && (
          <button
            className="secondary w-full"
            onClick={() => document.getElementById("leftover-totals")?.focus()}
          >
            {t("核對並套用到午餐", "Review and apply to lunch")}
            <ArrowDown aria-hidden="true" />
          </button>
        )}
        {source !== "manual" && undo}
      </div>
      <details>
        <summary>
          {t("連接電子秤（選填）", "Connect a scale (optional)")}
        </summary>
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
      </details>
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
                {t("秤的最小刻度", "Smallest scale division")}
                <select
                  value={division}
                  onChange={(e) => {
                    leave();
                    setDivision(+e.target.value);
                  }}
                >
                  {[1, 2, 5, 10, 20, 50].map((g) => (
                    <option key={g} value={g}>
                      {g} g
                    </option>
                  ))}
                </select>
              </label>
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
      {source !== "manual" && (
        <p className="text-sm">
          {t(
            "每次至少加 10 公克且超過一格，穩定 1.2 秒才記錄。重量持續下降或斷訊超過 3 秒後重量改變會停記。換桶前先按「完成秤重」，再重新歸零。中途很快換桶可能看不出來，讀值較慢的秤更容易漏掉。",
            "Add at least 10 g and more than one division. Hold steady for 1.2 s. A sustained drop or a change after a gap over 3 s stops recording. Press Finish weighing before you switch bins, then tare again. A quick swap can go unnoticed, more so on scales that report slowly.",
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
      <details>
        <summary>{t("食物混在一起？", "Food mixed together?")}</summary>
        <p>
          {t(
            "無法分菜時，先到「紀錄」把「整份午餐」設為這餐唯一的菜名，再分開秤兩種剩食。不要猜測各道菜的重量。",
            "If it cannot be split by dish, open Log and make “Whole lunch” the only dish. Then weigh the two kinds here. Do not guess a split.",
          )}
        </p>
      </details>
    </>
  );
}

type Ask = {
  id: string;
  undo: boolean;
  date: string;
  title: string;
  before: number;
  amount: number;
};
function Totals({
  meal,
  data,
  save,
  t,
  simulated,
  desk,
  notes,
  update,
  moving,
  movingNow,
  go,
}: View & Shared & { meal: Meal; go?: Props["go"] }) {
  const [message, say] = useState("");
  const [ask, setAsk] = useState<Ask | null>(null);
  const [problem, complain] = useState("");
  const [done, finished] = useState<{ id: string; amount: number } | null>(
    null,
  );
  const status = useRef<HTMLParagraphElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const language = t("中", "en");
  useLayoutEffect(() => say(""), [language]);
  const blocked = moving || notes.some((n) => n.meal === meal.id);
  const blockedNow = () =>
    movingNow.current() || readNotes(simulated).some((n) => n.meal === meal.id);
  const labels = {
    plate: t("餐盤剩食", "Plate waste"),
    unserved: t("未供應", "Unserved"),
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
      // Imported lunches can hold a weight that has no reading behind it.
      const held = meal.pending && !rows.length && d[kind] > 0;
      const kept = held && receipt?.ids === ids;
      const different = d[kind] !== total && !kept;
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
        held,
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
  const changed = t(
    "資料已在別處改變，請關閉後重新確認。",
    "This changed elsewhere. Close this window and review again.",
  );
  const failed = t(
    "未儲存，請檢查空間或重新整理。",
    "Not saved. Check storage or reload.",
  );
  type Field = (typeof fields)[number];
  // Always built from the latest data, so a stale window can be detected.
  function plan(f: Field, undo: boolean) {
    const amount = undo && f.receipt ? f.receipt.before : f.total;
    const next =
      !undo && f.rows.length
        ? apply(data, meal.id, f.d.name, f.kind, simulated)
        : replaceWeight(
            data,
            meal.id,
            f.d.name,
            f.kind,
            amount,
            undo && f.receipt?.pending,
          );
    if (typeof next === "string")
      return {
        amount,
        next: null,
        error: {
          empty: t("沒有讀值", "No readings"),
          prepared: t(
            "餐盤剩食加上未供應超過備餐量。",
            "Plate waste plus unserved exceeds prepared food.",
          ),
          rescue: t(
            "未供應重量不足以涵蓋餘食媒合登記量。",
            "Unserved would fall below the amount listed in Rescue.",
          ),
          simulated: t(
            "正式紀錄不能套用模擬讀值。",
            "Simulated weights cannot be applied to live records.",
          ),
        }[next],
      };
    return { amount, next, error: "" };
  }
  function commit(f: Field, undo: boolean, next: Space, amount: number) {
    if (!save(next)) return false;
    update((desk) => {
      const receipts = { ...desk.receipts };
      if (undo) delete receipts[f.id];
      else
        receipts[f.id] = receiptFor(
          receipts[f.id],
          f.d[f.kind],
          amount,
          !!meal.pending,
          f.ids,
        );
      return { ...desk, receipts };
    });
    say(
      f.title +
        " · " +
        (undo ? t("已復原", "Restored") : t("已確認", "Confirmed")),
    );
    finished(undo ? null : { id: f.id, amount });
    // The button is disabled or gone now, so move focus to the outcome.
    window.setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body)
        (result.current ?? status.current)?.focus();
    }, 50);
    return true;
  }
  // The open window must still describe what would be saved.
  const asked = ask && fields.find((f) => f.id === ask.id);
  const live = ask && asked ? plan(asked, ask.undo) : null;
  const fresh =
    !!ask &&
    !!asked &&
    !!live &&
    !live.error &&
    meal.date === ask.date &&
    asked.title === ask.title &&
    asked.d[asked.kind] === ask.before &&
    live.amount === ask.amount;
  const holdOff = !!ask && !ask.undo && blocked;
  function confirmAsk() {
    if (!ask || !asked || !live) return;
    if (!fresh || !live.next) {
      complain(changed);
      return;
    }
    if (!ask.undo && blockedNow()) {
      complain(
        t(
          "請等秤穩定或核對警示後再套用。",
          "Wait for a steady weight or review warnings before applying.",
        ),
      );
      return;
    }
    if (commit(asked, ask.undo, live.next, live.amount)) setAsk(null);
    else complain(failed);
  }
  return (
    <section
      id="leftover-totals"
      tabIndex={-1}
      className="card space-y-4 self-start scroll-mt-20"
    >
      <h2>{t("剩食總計", "Leftover totals")}</h2>
      {shown.length ? (
        <p>
          {t(
            "套用會取代午餐重量並保留讀值。關閉分頁前都能復原。",
            "Apply replaces lunch weights and keeps readings. You can undo until this tab closes.",
          )}
        </p>
      ) : (
        <div className="blank">
          <span className="sceneTile">
            <Scene name="weigh" />
          </span>
          <p>
            {t(
              "記下重量後，在這裡核對並更新午餐。",
              "Record a weight, then check it here to update the lunch.",
            )}
          </p>
        </div>
      )}
      {blocked && (
        <p className="error">
          {t(
            "請等秤穩定或核對警示後再套用。",
            "Wait for a steady weight or review warnings before applying.",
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
          <strong>{t("待登記的午餐", "Leftovers pending")}</strong>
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
              if (blockedNow()) return;
              const next = {
                ...data,
                meals: data.meals.map((m) =>
                  m.id === meal.id ? { ...m, pending: false } : m,
                ),
              };
              say(save(next) ? t("這餐已登記完", "Lunch complete") : failed);
            }}
          >
            {t("這餐已登記完", "Finish this lunch")}
          </button>
        </div>
      )}
      <p role="status" ref={status} tabIndex={-1}>
        {message}
      </p>
      {done && (
        <div
          ref={result}
          tabIndex={-1}
          className="space-y-2 rounded-2xl bg-[var(--leaf)] p-3"
          data-testid="apply-result"
        >
          <strong>
            {fields.find((f) => f.id === done.id)?.title} ·{" "}
            {t("午餐重量已更新為", "Lunch weight is now")} {weight(done.amount)}
          </strong>
          {go && (
            <div className="flex flex-wrap gap-2">
              {simulated && (
                <button
                  className="primary"
                  onClick={() => go("overview", true)}
                >
                  {t("回總覽看要改什麼", "See what to change")}
                </button>
              )}
              <button
                className={simulated ? "secondary" : "primary"}
                onClick={() => go("forecast")}
              >
                {t("看下一餐備餐", "See the next lunch plan")}
              </button>
              {meal.date === day() &&
                done.amount > 0 &&
                fields.find((f) => f.id === done.id)?.kind === "unserved" && (
                  <button className="secondary" onClick={() => go("rescue")}>
                    {t("把沒動過的食物交出去", "Pass on untouched food")}
                  </button>
                )}
            </div>
          )}
        </div>
      )}
      {ask && (
        <Modal
          t={t}
          title={t("確認午餐重量？", "Confirm lunch weight?")}
          close={() => setAsk(null)}
        >
          <div className="space-y-3">
            <p>
              {niceDate(ask.date, t)} · {ask.title}
            </p>
            <p className="change big">
              <span>{weight(ask.before)}</span>
              <ArrowRight aria-label={t("改成", "becomes")} />
              <b>{weight(ask.amount)}</b>
            </p>
            {!fresh && (
              <p role="alert" className="error">
                {changed}
              </p>
            )}
            {holdOff && fresh && (
              <p role="alert" className="error">
                {t(
                  "請等秤穩定或核對警示後再套用。",
                  "Wait for a steady weight or review warnings before applying.",
                )}
              </p>
            )}
            {problem && (
              <p role="alert" className="error">
                {problem}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button className="secondary" onClick={() => setAsk(null)}>
                {t("取消", "Cancel")}
              </button>
              <button
                className="primary"
                disabled={!fresh || holdOff}
                onClick={confirmAsk}
              >
                {t("確認", "Confirm")}
              </button>
            </div>
          </div>
        </Modal>
      )}
      {shown.map(
        ({
          id,
          d,
          kind,
          rows,
          total,
          receipt,
          different,
          checked,
          held,
          title,
        }) => {
          const action = (undo: boolean) => {
            if (!undo && blockedNow()) return;
            const field = fields.find((f) => f.id === id)!;
            const made = plan(field, undo);
            if (made.error || !made.next) {
              say(made.error);
              return;
            }
            if (undo && d[kind] === made.amount) {
              if (!commit(field, undo, made.next, made.amount)) say(failed);
              return;
            }
            complain("");
            setAsk({
              id,
              undo,
              date: meal.date,
              title,
              before: d[kind],
              amount: made.amount,
            });
          };
          const label = rows.length
            ? t("套用", "Apply")
            : t("確認為 0", "Confirm zero");
          return (
            <div
              key={id}
              className="border-t border-[var(--line)] pt-3 space-y-2 text-sm"
            >
              <div className="weighRow">
                <Food name={d.name} />
                <div>
                  <strong>
                    <KindIcon kind={kind} />
                    {title}
                  </strong>
                  <p className="change">
                    <span>
                      <small>{t("午餐紀錄", "Lunch log")}</small>{" "}
                      {weight(d[kind])}
                    </span>
                    {rows.length > 0 && (
                      <>
                        {d[kind] !== total && <ArrowRight aria-hidden="true" />}
                        <b>
                          <small>
                            {rows.every((r) => r.source === "manual") &&
                              t("手動", "Manual") + " · "}
                            {t(
                              `${rows.length} 筆`,
                              `${rows.length} ${rows.length === 1 ? "entry" : "entries"}`,
                            )}
                          </small>{" "}
                          {weight(total)}
                        </b>
                      </>
                    )}
                  </p>
                </div>
              </div>
              {different && (rows.length > 0 || receipt || meal.pending) && (
                <p className={receipt ? "error" : "text-sm"}>
                  {held && !receipt
                    ? t(
                        "這項已有重量，可沿用或重新登記。",
                        "This already has a weight. Keep it or log it again.",
                      )
                    : receipt
                      ? t("午餐與登記不一致", "Lunch and log differ")
                      : t("尚未套用到午餐", "Not applied to lunch yet")}
                </p>
              )}
              {rows.some((r) => r.source !== "manual") &&
                (["manual", "scale", "simulated"] as const).map((s) => {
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
                {held && !checked && (
                  <button
                    className="secondary min-h-12!"
                    aria-label={t("沿用", "Keep") + " " + title}
                    disabled={blocked}
                    onClick={(e) => {
                      e.currentTarget.focus();
                      if (blockedNow()) return;
                      const field = fields.find((f) => f.id === id)!;
                      // The weight stays the same. Only the check is new.
                      if (!commit(field, false, data, d[kind])) say(failed);
                    }}
                  >
                    {t("沿用", "Keep")} {weight(d[kind])}
                  </button>
                )}
                {(rows.length > 0 || meal.pending) && (
                  <button
                    className="secondary min-h-12!"
                    aria-label={label + " " + title}
                    disabled={checked || blocked}
                    onClick={(e) => {
                      e.currentTarget.focus();
                      action(false);
                    }}
                  >
                    {checked ? t("已確認", "Confirmed") : label}
                  </button>
                )}
                {receipt && (
                  <button
                    className="secondary min-h-12!"
                    aria-label={t("復原套用", "Undo apply") + " " + title}
                    onClick={(e) => {
                      e.currentTarget.focus();
                      action(true);
                    }}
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
        <details className="border-t border-[var(--line)]">
          <summary>
            {t("未在這裡登記", "Not logged here")} · {rest.length}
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
