import * as Dialog from "@radix-ui/react-dialog";
import { X, Plus } from "lucide-react";
import { Scene, type SceneName } from "./pictures";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { day, type Space, type Meal } from "./core";
export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
export type T = (zh: string, en: string) => string;
export type Page =
  | "overview"
  | "log"
  | "station"
  | "feedback"
  | "forecast"
  | "rescue"
  | "home"
  | "lab";
export type View = {
  t: T;
  data: Space;
  simulated: boolean;
  save: (next: Space) => boolean;
  add: (m?: Meal) => void;
};
export const num = (n: number, d = 1) =>
  Number(n.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d });
/** Grams that never round a real amount down to zero. */
export const grams = (g: number) => (g > 0 && g < 0.05 ? "<0.1" : num(g));
export const kg = (g: number) => num(g / 1000, 3) + " kg";
export const weight = (g: number) => (g >= 1000 ? kg(g) : num(g) + " g");
/** A saved date the way people say it. The year shows only when it differs. */
export const niceDate = (date: string, t: T, weekday = true) => {
  // An empty field or a day that does not exist, such as Feb 30, stays as typed.
  const time = Date.parse(date);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date)
    return date;
  return new Intl.DateTimeFormat(t("zh-TW", "en-US"), {
    weekday: weekday ? "short" : undefined,
    month: t("numeric", "short") as "numeric" | "short",
    day: "numeric",
    year: date.slice(0, 4) === day().slice(0, 4) ? undefined : "numeric",
    timeZone: "UTC",
  }).format(time);
};
/** Today's date, kept right while the app stays open past midnight. */
export function useToday() {
  const [today, setToday] = useState(() => day());
  useEffect(() => {
    const check = () => setToday(day());
    const timer = window.setInterval(check, 15_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
const labels = new Map<string, [string, string]>();
// Register [Traditional Chinese, English] names used by bundled demo records.
export const learn = (pairs: [string, string][]) => {
  for (const pair of pairs) {
    labels.set(pair[0], pair);
    labels.set(pair[1], pair);
  }
};
learn(
  Object.entries({
    白飯: "Rice",
    照燒雞腿: "Teriyaki chicken",
    番茄炒蛋: "Tomato & egg",
    炒高麗菜: "Stir-fried cabbage",
    試行大小份: "Portion options",
    巷口麵館: "Corner Noodles",
    日光食堂: "Sun Kitchen",
    牛肉麵: "Beef noodles",
    雞肉飯: "Chicken rice",
    下次一碗改小份: "Order one small bowl next time",
  }),
);
export const local = (s: string, t: T) => {
  const pair = labels.get(s);
  return pair ? t(...pair) : s;
};
export const why = (t: T) => ({
  portion: t("份量太多", "Portion too big"),
  taste: t("口味不合", "Didn’t like it"),
  time: t("時間不夠", "Too little time"),
  appetite: t("不太餓", "Not hungry"),
  other: t("其他", "Other"),
  finished: t("全部吃完", "Finished it all"),
});
export const tips = (t: T) => ({
  short: t(
    "曾經缺餐，請先確認供應足夠，再考慮調整份量。",
    "A shortage was recorded. Check supply before changing portions.",
  ),
  supply: t(
    "未供應的食物較多，先比對預訂和實際到餐人數。",
    "Unserved food dominates. Check reservations against attendance.",
  ),
  observe: t(
    "繼續記錄午餐，確認剩食與缺餐狀況。",
    "Keep logging meals to check waste and shortages.",
  ),
  portion: t(
    "試試大小份選擇，保留續餐，再比較每人剩食。",
    "Try two portion sizes with refills. Compare waste per diner.",
  ),
  taste: t(
    "先問學生哪道菜需要調整口味，再試做新版本。",
    "Ask which dish needs a recipe change, then test it.",
  ),
  time: t(
    "先檢查排隊時間，看看能否延長實際用餐時間。",
    "Check time in line and protect time to eat.",
  ),
  appetite: t(
    "試試讓學生自選第一份份量，並開放續餐。",
    "Let diners choose their first portion and allow refills.",
  ),
  ask: t(
    "目前沒有明顯原因，先收集更多用餐回饋。",
    "No clear pattern yet. Collect more feedback.",
  ),
  other: t(
    "其他原因較多，請向用餐者了解情況。",
    "Ask diners what else affected their meal.",
  ),
});
export function Modal({
  title,
  close,
  children,
  t,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  t: T;
}) {
  const id = useId();
  const [opener] = useState(() => document.activeElement);
  const dismiss = useRef(close);
  useEffect(() => {
    dismiss.current = close;
  });
  // The phone's back button closes an open sheet before leaving the page.
  useEffect(() => {
    const own = () => history.state?.sheet === id;
    if (!own()) history.pushState({ sheet: id }, "");
    const back = () => {
      if (!own()) dismiss.current();
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      // Another page or sheet may have taken over this history entry.
      setTimeout(() => {
        if (own()) history.back();
      });
    };
  }, [id]);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/35 z-20" />
        <Dialog.Content
          aria-describedby={undefined}
          onPointerDownOutside={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            if (!(opener instanceof HTMLElement) || !opener.isConnected) return;
            e.preventDefault();
            opener.focus();
          }}
          className="modal"
        >
          <div className="row modalHead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label={t("關閉", "Close")} className="icon">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Empty({ t, add }: Pick<View, "t" | "add">) {
  return (
    <section className="card empty">
      <h2>{t("從今天的午餐開始", "Start with today’s lunch")}</h2>
      <ol className="firstSteps">
        {(
          [
            ["supply", t("填菜單和備餐量", "Add the menu and amount cooked")],
            ["weigh", t("秤兩種剩食", "Weigh the two kinds of leftovers")],
            ["see", t("看下次可以改什麼", "See what to change next time")],
          ] satisfies [SceneName, string][]
        ).map(([scene, label], i) => (
          <li key={scene}>
            <span className="sceneTile">
              <Scene name={scene} />
            </span>
            <span>
              <b>{i + 1}</b> {label}
            </span>
          </li>
        ))}
      </ol>
      <button className="primary" onClick={() => add()}>
        <Plus />
        {t("記錄午餐", "Log lunch")}
      </button>
      <small>
        {t(
          "已有試算表？按右上角的設定就能匯入。",
          "Have a spreadsheet? Import it from Settings at the top right.",
        )}
      </small>
    </section>
  );
}
