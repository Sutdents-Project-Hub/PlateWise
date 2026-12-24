import { useState } from "react";
import { createPortal } from "react-dom";
import { day } from "../core";
import { eventOnly } from "../review/findings";
import { trialTitle } from "../Trial";
import { local, Modal, num, weight, type T, type View } from "../ui";
import {
  dailyWeights,
  schoolReport,
  type ReportWeeks,
  type SchoolReportData,
} from "./report";
import "./report.css";

type Section = {
  title: string;
  lines?: string[];
  table?: { headers: string[]; rows: string[][] };
};

function reportSections(
  data: SchoolReportData,
  selected: number,
  t: T,
): Section[] {
  const { summary, previous, handovers } = data;
  const unserved = t("未供應", "Unserved");
  const plate = t("餐盤剩食", "Plate waste");
  const grams = (value: number, people: number) =>
    people ? num(value / people) : "—";
  const unit = t("公克／人", "g/diner");
  const share = summary.waste
    ? num((summary.unserved / summary.waste) * 100)
    : null;
  const trial = data.trials[selected] ?? data.trials[0];
  const trialLines: string[] = [];
  if (trial) {
    const { plan, completed, result, count } = trial;
    // Keep the verdict wording aligned with the Overview's Trial panel.
    const verdict = {
      lower: eventOnly(plan)
        ? t(
            "每人剩食比之前少，也可能只是自然回落",
            "Lower than before, but this may be a natural drop",
          )
        : t("每人剩食比之前少", "Lower than before"),
      higher: t("每人剩食比之前多", "Higher than before"),
      unclear: t("差異不明顯", "No clear difference"),
      shortage: t("缺餐比例增加", "Shortages were more frequent"),
      insufficient: t("可比較餐次不足", "Not enough comparable lunches"),
    };
    const target =
      result.reached === null
        ? t("目標無法評估", "Target unavailable")
        : result.reached
          ? t("達標", "Target met")
          : t("未達標", "Target missed");
    trialLines.push(
      trialTitle(plan, t) + " · " + completed,
      [verdict[result.verdict], target].join(" · ") +
        " · " +
        t(
          `採用 ${result.used.length}／${count} 餐`,
          `${result.used.length} of ${count} lunches compared`,
        ) +
        " · " +
        t("觀察結果", "Observational"),
    );
    if (result.estimate)
      trialLines.push(
        t("每人剩食", "Waste per diner") +
          " " +
          num(result.estimate.baseline) +
          " → " +
          num(result.estimate.current) +
          " g",
      );
  } else {
    trialLines.push(
      t(
        "期間內沒有完成且可出具結果的試行。",
        "No trials finished with results in this period.",
      ),
    );
  }
  const missing = t(
    "部分菜色缺係數，未估算",
    "not estimated, some dishes have no factor",
  );
  const burden = [
    t("食材成本", "Food cost") +
      " · " +
      (summary.price == null ? missing : "NT$ " + num(summary.price, 0)),
    t("碳足跡", "Carbon footprint") +
      " · " +
      (summary.carbon == null ? missing : num(summary.carbon) + " kg CO₂e"),
  ];
  return [
    {
      title: t("本期結論", "Summary"),
      lines: [
        !data.weighed
          ? t(
              "這段期間沒有已秤重的午餐，資料不足以分析剩食。",
              "No weighed lunches in this period. Waste data are insufficient.",
            )
          : share === null
            ? t(
                "已秤重的午餐沒有記錄到剩食。",
                "No waste was recorded in the weighed lunches.",
              )
            : t(
                `在已秤重的午餐中，未供應占剩食重量的 ${share}%。`,
                `Unserved food made up ${share}% of waste by weight in weighed lunches.`,
              ),
        ...(data.kinds && summary.unserved
          ? [
              t(
                `未供應平均每人：活動日 ${num(data.kinds.event)} 公克（${data.kinds.events} 餐），一般日 ${num(data.kinds.usual)} 公克（${data.kinds.regular} 餐）。`,
                `Unserved per diner was ${num(data.kinds.event)} g on event days (${data.kinds.events} lunches) and ${num(data.kinds.usual)} g on regular days (${data.kinds.regular} lunches).`,
              ),
            ]
          : []),
      ],
    },
    ...(data.weighed
      ? [
          {
            title: t("剩食重量", "Waste measured"),
            lines: [
              previous
                ? t(
                    `前期 ${data.priorStart} 至 ${data.priorEnd} · 已秤 ${data.priorCount} 餐`,
                    `Prior period ${data.priorStart} to ${data.priorEnd} · ${data.priorCount} weighed lunches`,
                  )
                : t(
                    `前期僅秤重 ${data.priorCount} 餐，未滿 5 餐，無法比較。`,
                    `Comparison unavailable. Only ${data.priorCount} of the required 5 weighed lunches in the prior period.`,
                  ),
            ],
            table: {
              headers: [
                t("類別", "Type"),
                t("本期", "Current"),
                ...(previous ? [t("前期", "Prior")] : []),
              ],
              rows: (
                [
                  ["unserved", unserved],
                  ["plate", plate],
                ] as const
              ).map(([kind, label]) => [
                label,
                weight(summary[kind]) +
                  " · " +
                  grams(summary[kind], summary.people) +
                  " " +
                  unit,
                ...(previous
                  ? [
                      weight(previous[kind]) +
                        " · " +
                        grams(previous[kind], previous.people) +
                        " " +
                        unit,
                    ]
                  : []),
              ]),
            },
          },
          {
            title: t("每週剩食（公克／人）", "Weekly waste (g/diner)"),
            table: {
              headers: [t("週期", "Week"), unserved, plate],
              rows: data.weekly.map(({ first, last, total }) => [
                first.slice(5) + " – " + last.slice(5),
                grams(total.unserved, total.people),
                grams(total.plate, total.people),
              ]),
            },
          },
          {
            title: t("剩食最多的菜色", "Most wasted dishes"),
            lines: data.dishes.length
              ? data.dishes.map(
                  (dish) => local(dish.name, t) + " · " + weight(dish.waste),
                )
              : [t("無剩食紀錄。", "No waste recorded.")],
          },
        ]
      : []),
    { title: t("已完成的試行", "Completed trial"), lines: trialLines },
    {
      title: t("餘食交接", "Surplus handover"),
      lines: [
        t("已取件", "Collected") +
          " " +
          weight(handovers.collected) +
          " · " +
          t("夥伴回報人數", "People reported by partners") +
          " " +
          num(handovers.people) +
          " · " +
          t("已丟棄", "Discarded") +
          " " +
          weight(handovers.discarded),
        t(
          "依交接或丟棄日期統計，回報人數可能重複。取件不等於吃掉，重量不計入剩食減量。",
          "Counted by pickup or discard date. People may be counted twice. Collection does not measure consumption and is excluded from waste reductions.",
        ),
      ],
    },
    ...(data.weighed
      ? [{ title: t("估算剩食負擔", "Estimated waste burden"), lines: burden }]
      : []),
    ...(data.weighed
      ? [
          {
            title: t("缺餐次數", "Shortages"),
            lines: [
              t(
                `已秤重午餐中有 ${summary.short} 次缺餐。`,
                `Weighed lunches with a shortage: ${summary.short}.`,
              ),
            ],
          },
        ]
      : []),
  ];
}

function ReportBody({
  sections,
  intro,
  footer,
  printTitle,
}: {
  sections: Section[];
  intro: string[];
  footer: string;
  printTitle?: string;
}) {
  return (
    <>
      {printTitle && <h1>{printTitle}</h1>}
      <div>
        {intro.map((line, index) => (
          <p key={line}>{index === 0 ? <strong>{line}</strong> : line}</p>
        ))}
      </div>
      {sections.map(({ title, lines, table }) => (
        <section key={title}>
          <h2>{title}</h2>
          {lines?.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
          {table && (
            <table aria-label={title}>
              <thead>
                <tr>
                  {table.headers.map((label) => (
                    <th key={label} scope="col">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map(([label, ...values]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {values.map((value, index) => (
                      <td key={index}>{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      <footer>{footer}</footer>
    </>
  );
}

export function SchoolReport({
  data,
  t,
  simulated,
  close,
}: Pick<View, "data" | "t" | "simulated"> & {
  close: () => void;
}) {
  const [weeks, setWeeks] = useState<ReportWeeks>(4);
  const [trialIndex, setTrialIndex] = useState(0);
  // manual holds the text to select when the clipboard is unavailable.
  const [copied, setCopied] = useState<{
    manual?: { label: string; text: string };
  } | null>(null);
  const report = schoolReport(data, day(), weeks);
  const title = t("學校報告", "School report");
  const intro = [
    ...(simulated || report.simulated ? [t("模擬資料", "Simulated data")] : []),
    t(`${report.start} 至 ${report.end}`, `${report.start} to ${report.end}`),
    t(
      `已秤重 ${report.weighed} 餐 · 待秤重 ${report.pending} 餐`,
      `Weighed lunches ${report.weighed} · Awaiting weighing ${report.pending}`,
    ),
  ];
  const footer = t(
    `來源：PlateWise 的午餐、試行與餘食交接紀錄 · 產生日期 ${report.end}`,
    `Source: PlateWise lunch, trial and surplus records · Generated ${report.end}`,
  );
  const sections = reportSections(report, trialIndex, t);
  const plain = [
    title,
    ...intro,
    ...sections.map(({ title, lines, table }) =>
      [
        title,
        ...(lines ?? []),
        ...(table
          ? [table.headers, ...table.rows].map((row) => row.join(" | "))
          : []),
      ].join("\n"),
    ),
    footer,
  ].join("\n\n");

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied({});
    } catch {
      setCopied({ manual: { label, text } });
    }
  }

  return (
    <Modal title={title} t={t} close={close}>
      <div className="schoolReportControls">
        <label>
          {t("報告期間", "Report period")}
          <select
            value={weeks}
            onChange={(event) => {
              setWeeks(Number(event.target.value) === 8 ? 8 : 4);
              setTrialIndex(0);
              setCopied(null);
            }}
          >
            <option value={4}>{t("最近 4 週", "Last 4 weeks")}</option>
            <option value={8}>{t("最近 8 週", "Last 8 weeks")}</option>
          </select>
        </label>
        {report.trials.length > 1 && (
          <label>
            {t("報告中的試行", "Trial to include")}
            <select
              value={trialIndex}
              onChange={(event) => {
                setTrialIndex(Number(event.target.value));
                setCopied(null);
              }}
            >
              {report.trials.map(({ plan, completed }, index) => (
                <option value={index} key={plan.id}>
                  {completed} · {trialTitle(plan, t)}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="schoolReportActions">
          <button className="secondary" onClick={() => window.print()}>
            {t("列印", "Print")}
          </button>
          <button
            className="secondary"
            onClick={() => copy(t("報告文字", "Report text"), plain)}
          >
            {t("複製文字", "Copy text")}
          </button>
          <button
            className="secondary"
            disabled={!report.weighed && !report.pending}
            onClick={() =>
              copy(
                t("每日重量表", "Daily weights table"),
                dailyWeights(data, day(), weeks, t, simulated),
              )
            }
          >
            {t("複製每日重量", "Copy daily weights")}
          </button>
        </div>
        <p role="status">
          {copied &&
            (copied.manual
              ? t(
                  "無法自動複製。請從文字框選取內容。",
                  "Clipboard unavailable. Select the text to copy it.",
                )
              : t("已複製。", "Copied."))}
        </p>
        {copied?.manual && (
          <textarea
            aria-label={copied.manual.label}
            readOnly
            rows={6}
            wrap="off"
            value={copied.manual.text}
          />
        )}
      </div>
      <article className="schoolReport">
        <ReportBody {...{ sections, intro, footer }} />
      </article>
      {createPortal(
        <article className="schoolReport schoolReportPrint">
          <ReportBody {...{ sections, intro, footer }} printTitle={title} />
        </article>,
        document.body,
      )}
    </Modal>
  );
}
