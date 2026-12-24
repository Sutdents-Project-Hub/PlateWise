import "./overview/overview.css";
import { DemoIntro } from "./overview/DemoIntro";
import { findings } from "./review/findings";
import { Proposal, Trial } from "./Trial";
import { SchoolReport } from "./report/SchoolReport";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  Scale,
  UsersRound,
  ChartPie,
  CalendarDays,
  Sprout,
  ChevronRight,
  Drumstick,
  EggFried,
  Flag,
  LeafyGreen,
  Soup,
  Utensils,
} from "lucide-react";
import {
  day,
  weighed,
  feedback,
  rank,
  reasons,
  sum,
  totals,
  type Meal,
} from "./core";
import {
  Empty,
  grams,
  local,
  num,
  weight,
  why,
  type Page,
  type T,
  type View,
} from "./ui";
import { KindIcon, Split, WastePlate } from "./kinds";

// Round gridlines, about five of them, ending just above the tallest bar.
function scale(max: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, max / 5)));
  const step = unit * ([1, 2, 2.5, 5].find((n) => n * unit * 5 >= max) ?? 10);
  return { step, lines: Math.max(1, Math.ceil(max / step)) };
}
// Long gridline numbers would run under the bars.
const compact = (n: number, t: T) =>
  n < 10000
    ? n
    : n.toLocaleString(t("zh-TW", "en-US"), { notation: "compact" });
function Trend({ list, t, edit }: { list: Meal[]; t: T; edit: View["add"] }) {
  const series = list.map((m) => ({ ...totals([m]), m })).reverse();
  const { step, lines } = scale(Math.max(...series.map((r) => r.per)));
  // Many lunches scroll sideways, starting at the latest.
  const plot = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (plot.current) plot.current.scrollLeft = plot.current.scrollWidth;
  }, [list.length]);
  return (
    <section className="card">
      <div className="row">
        <h2>{t("每人剩食趨勢", "Waste per diner")}</h2>
        <small>{t("公克 / 人", "g / diner")}</small>
      </div>
      <div className="legend">
        <span>
          <i className="unserved" />
          {t("未供應", "Unserved")}
        </span>
        <span>
          <i className="plate" />
          {t("餐盤剩食", "Plate waste")}
        </span>
        {series.some(({ m }) => m.event) && (
          <span>
            <Flag aria-hidden="true" />
            {t("活動日", "Event day")}
          </span>
        )}
      </div>
      <div className="chart">
        {Array.from({ length: lines + 1 }, (_, i) => (
          <div
            className="tick"
            key={i}
            style={{ bottom: (i * 100) / lines + "%" }}
          >
            {compact(step * i, t)}
          </div>
        ))}
        <div className="bars" ref={plot}>
          {series.map(({ m, per, plate, unserved, people }, i) => {
            const label =
              m.date +
              " · " +
              grams(per) +
              " g · " +
              t("餐盤剩食", "Plate waste") +
              " " +
              grams(plate / people) +
              " g · " +
              t("未供應", "Unserved") +
              " " +
              grams(unserved / people) +
              " g" +
              (m.event ? " · " + t("活動日", "Event day") : "");
            return (
              <button
                key={m.id}
                aria-label={label}
                title={label}
                onClick={() => edit(m)}
              >
                <b style={{ height: (per * 100) / (step * lines) + "%" }}>
                  {m.event && <Flag aria-hidden="true" />}
                  {unserved > 0 && (
                    <i
                      className="unserved"
                      style={{ flex: `${unserved} 1 0` }}
                    />
                  )}
                  {plate > 0 && (
                    <i className="plate" style={{ flex: `${plate} 1 0` }} />
                  )}
                </b>
                {i % Math.ceil(list.length / 7) === 0 && (
                  <small>{m.date.slice(5).replace("-", "/")}</small>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
const dishIcons = new Map([
  ["Rice", Soup],
  ["Stir-fried cabbage", LeafyGreen],
  ["Teriyaki chicken", Drumstick],
  ["Tomato & egg", EggFried],
]);
export function Overview({
  t,
  data,
  add,
  save,
  simulated,
  go,
  atNext = false,
  arrived,
  dismissIntro,
}: {
  go: (page: Page, jump?: boolean) => void;
  atNext?: boolean;
  arrived?: () => void;
  dismissIntro?: () => void;
} & View) {
  const wasteHeading = useRef<HTMLHeadingElement>(null);
  const next = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(7);
  const [reportOpen, setReportOpen] = useState(false);
  const reportButton = (
    <button className="secondary mt-3" onClick={() => setReportOpen(true)}>
      {t("學校報告", "School report")}
    </button>
  );
  const reportModal = reportOpen && (
    <SchoolReport
      {...{ data, t, simulated }}
      close={() => setReportOpen(false)}
    />
  );
  const measured = weighed(data.meals);
  const list = measured.slice(0, n),
    last = measured.slice(n, n * 2);
  const pending = data.meals.length - measured.length;
  const waiting =
    pending > 0 ? (
      <button className="link" onClick={() => go("log")}>
        {t("待秤重", "Awaiting weighing")} · {pending}
      </button>
    ) : null;
  const cutoff = day(-(new Date().getDay() || 7));
  const props = { t, data, add, save, simulated };
  const showNext = () => {
    next.current?.focus({ preventScroll: true });
    next.current?.scrollIntoView({ block: "start" });
  };
  useEffect(() => {
    if (!atNext) return;
    showNext();
    arrived?.();
  }, [atNext, arrived]);
  const intro = simulated && dismissIntro && (
    <DemoIntro
      t={t}
      dismiss={() => {
        dismissIntro();
        (wasteHeading.current ?? next.current)?.focus({ preventScroll: true });
      }}
      weigh={() => go("station")}
      review={showNext}
      plan={() => go("forecast", true)}
      share={() => go("rescue")}
    />
  );
  const proposal = (list.length > 0 || simulated) && (
    <div
      className="overviewNext"
      ref={next}
      role="region"
      aria-label={t("下次午餐試什麼", "What to try next")}
      tabIndex={-1}
    >
      <Proposal
        key={data.trials.length}
        cutoff={cutoff}
        {...props}
        items={findings(measured.filter((m) => m.date <= cutoff))}
      />
    </div>
  );
  if (!list.length)
    return (
      <>
        {intro}
        {waiting ?? <Empty add={add} t={t} />}
        {reportButton}
        {reportModal}
        {proposal}
        <Trial {...props} />
      </>
    );
  const a = totals(list),
    b = totals(last);
  const change =
    last.length === n && b.per ? ((a.per - b.per) / b.per) * 100 : null;
  const sorted = rank(list),
    v = feedback(list),
    count = sum(Object.values(v));
  return (
    <>
      {intro}
      <div className="row range flex-wrap">
        <span className="inline-flex items-center gap-2">
          <CalendarDays />
          {list.at(-1)?.date} – {list[0].date}
        </span>
        {waiting}
        <select
          aria-label={t("分析餐次", "Range")}
          value={n}
          onChange={(e) => setN(+e.target.value)}
        >
          {[7, 14, 28].map((x) => (
            <option key={x} value={x}>
              {t("最近 " + x + " 餐", "Last " + x + " meals")}
            </option>
          ))}
        </select>
      </div>
      <div className="duo">
        <section className="card wasteHero">
          <h2 ref={wasteHeading} tabIndex={-1}>
            {t("平均每人剩食", "Average waste per diner")}
          </h2>
          <div className="wasteBoard">
            <WastePlate
              unserved={a.unserved / a.people}
              plate={a.plate / a.people}
              t={t}
            />
            <div className="wastePair">
              {(
                [
                  {
                    kind: "unserved",
                    label: t("未供應", "Unserved"),
                    total: a.unserved,
                    action: t("核對人數與備餐", "Check headcount and prep"),
                  },
                  {
                    kind: "plate",
                    label: t("餐盤剩食", "Plate waste"),
                    total: a.plate,
                    action: t("調整份量與菜單", "Review portions and menus"),
                  },
                ] as const
              ).map(({ kind, label, total, action }) => (
                <div key={kind} className={`wastePile ${kind}`}>
                  <KindIcon kind={kind} />
                  <h3>{label}</h3>
                  <div className="wasteAmount">
                    {grams(total / a.people)} <span>{t("公克", "g")}</span>
                  </div>
                  <p>{action}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="wasteSummary">
            {change != null ? (
              <div className="flex gap-2 items-center text-sm">
                <strong
                  aria-label={
                    change > 0
                      ? t("增加", "Increase")
                      : change < 0
                        ? t("減少", "Decrease")
                        : t("持平", "Unchanged")
                  }
                  className={change > 0 ? "up" : "down"}
                >
                  {change > 0 ? (
                    <ArrowUpRight />
                  ) : change < 0 ? (
                    <ArrowDownRight />
                  ) : null}
                  {num(Math.abs(change))}%
                </strong>
                {t("對比前 " + n + " 餐", "vs prior " + n)}
              </div>
            ) : (
              <small>
                {t(
                  "已記錄 " + list.length + " 餐",
                  `Based on ${list.length} ${list.length === 1 ? "meal" : "meals"}`,
                )}
              </small>
            )}
          </div>
          <div className="wasteStats">
            {[
              [<Scale />, t("剩食總重", "Total waste"), weight(a.waste)],
              [<UsersRound />, t("用餐人次", "Diners"), num(a.people)],
              [<ChartPie />, t("剩食比例", "Waste rate"), num(a.rate) + "%"],
            ].map(([icon, name, value]) => (
              <div key={String(name)}>
                <p>
                  {icon}
                  {name}
                </p>
                <b>{value}</b>
              </div>
            ))}
          </div>
          {reportButton}
        </section>
        {proposal}
        {reportModal}
      </div>
      <Trial key={data.trials.length} {...props} />
      <div className="duo">
        <Trend t={t} list={list} edit={add} />
        <section className="card">
          <div className="row">
            <h2>{t("剩食最多的菜色", "Most wasted dishes")}</h2>
            <button className="link" onClick={() => go("log")}>
              {t("紀錄", "Logs")}
              <ChevronRight />
            </button>
          </div>
          <div className="rank">
            {sorted.slice(0, 5).map((r) => {
              const Icon =
                dishIcons.get(local(r.name, (_, en) => en)) ?? Utensils;
              return (
                <div key={r.name} className="flex gap-3 items-center">
                  <span className="rankIcon">
                    <Icon aria-hidden="true" />
                  </span>
                  <div className="grow min-w-0">
                    <div className="row text-sm">
                      <b className="truncate">{local(r.name, t)}</b>
                      <span className="shrink-0">{weight(r.waste)}</span>
                    </div>
                    <Split
                      t={t}
                      unserved={r.unserved}
                      plate={r.plate}
                      share={sorted[0].waste ? r.waste / sorted[0].waste : 0}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <div className="duo">
        <section className="card">
          <div className="row">
            <h2>{t("用餐回饋", "Diner feedback")}</h2>
            <button className="link" onClick={() => go("feedback")}>
              {t("收集回饋", "Collect")}
              <ArrowRight />
            </button>
          </div>
          <p className="mt-2">
            {count} {t("則回饋，含", "responses, including")} {v.finished}{" "}
            {t("則全部吃完", "finished meals")}
          </p>
          <div className="flex flex-wrap gap-2 my-4">
            {reasons.slice(0, -1).map((r) => (
              <span key={r} className="tag">
                {why(t)[r]} · {v[r]}
              </span>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="row">
            <h2>{t("影響估算", "Estimated impact")}</h2>
            <Sprout />
          </div>
          <div className="grid grid-cols-2 gap-3 my-4">
            <div>
              <p>{t("浪費食材金額", "Wasted food")}</p>
              <h2>
                {a.price != null
                  ? "NT$ " + num(a.price, 0)
                  : t("缺係數", "Missing factor")}
              </h2>
            </div>
            <div>
              <p>{t("剩食碳足跡", "Waste footprint")}</p>
              <h2>
                {a.carbon != null
                  ? num(a.carbon) + " kg CO₂e"
                  : t("缺係數", "Missing factor")}
              </h2>
            </div>
          </div>
          <p>
            {t(
              "依菜色係數估算，缺值不顯示。金額和碳排代表剩食負擔，尚未證明節省。",
              "Uses per-dish factors. Missing factors hide estimates. These are waste impacts, not savings.",
            )}
          </p>
          <button className="link mt-3" onClick={() => go("forecast")}>
            {t("規劃下次供餐", "Plan a lunch")}
            <ArrowRight />
          </button>
        </section>
      </div>
    </>
  );
}
