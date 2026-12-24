import { causes, day, sum } from "../core";
import { wasteWeeks } from "../home-core";
import { Compare } from "../kinds";
import { num, type View } from "../ui";
import { causeLabels } from "./foods";

function HabitTree({ logDays }: { logDays: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 144 116" className="home-tree">
      <circle cx="72" cy="56" r="50" fill="#dff0e4" />
      <path
        d="M20 101 Q72 91 124 101"
        fill="none"
        stroke="#8fa39a"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M72 97 Q74 82 69 66"
        fill="none"
        stroke="#8a5a3a"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {logDays >= 1 && (
        <path
          className="tree-growth"
          d="M72 82 C55 80 44 73 45 61 C59 61 70 66 72 82Z"
          fill="#3f8f5c"
        />
      )}
      {logDays >= 2 && (
        <path
          className="tree-growth"
          d="M71 77 C74 59 83 54 98 54 C96 67 87 75 71 77Z"
          fill="#a5dc86"
        />
      )}
      {logDays >= 3 && (
        <path
          className="tree-growth"
          d="M70 70 C58 56 60 42 72 31 C81 45 81 58 70 70Z"
          fill="#0f6047"
        />
      )}
      {logDays >= 5 && (
        <path
          className="tree-growth"
          d="M74 56 C81 44 89 43 100 44 C97 54 85 59 74 56Z"
          fill="#6fbf73"
        />
      )}
      {logDays >= 7 && (
        <path
          className="tree-growth"
          d="M66 58 C54 52 49 43 49 34 C60 36 68 45 66 58Z"
          fill="#6fbf73"
        />
      )}
      <path
        d="M47 98 L38 91 M101 98 L107 90"
        stroke="#a5dc86"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Progress({ t, data }: Pick<View, "t" | "data">) {
  const [current, ...earlier] = wasteWeeks(data, day());
  const labels = causeLabels(t);
  const previousDays = sum(earlier.map((week) => week.days));
  const rows = causes.map((cause) => ({
    cause,
    current: current.days ? (current.grams?.[cause] ?? 0) / current.days : null,
    previous: previousDays
      ? sum(earlier.map((week) => week.grams?.[cause] ?? 0)) / previousDays
      : null,
  }));
  const max = Math.max(
    1,
    ...rows.flatMap((row) => [row.current ?? 0, row.previous ?? 0]),
  );
  const currentAverage = Number(
    sum(rows.map((row) => row.current ?? 0)).toFixed(1),
  );
  const previousAverage = Number(
    sum(rows.map((row) => row.previous ?? 0)).toFixed(1),
  );
  const delta = currentAverage - previousAverage;
  const grams = (value: number) => t(`${num(value)} 公克`, `${num(value)} g`);
  const coverage = (week: typeof current) =>
    t(
      `${week.days} 天有紀錄 · ${week.zero} 天確認零剩食 · ${week.missing} 天沒紀錄`,
      `${week.days} days logged · ${week.zero} confirmed zero · ${week.missing} unlogged`,
    );

  return (
    <section className="card space-y-3">
      <div className="home-progress-head">
        <div>
          <h2>{t("剩食變多還是變少？", "How has waste changed?")}</h2>
          <p className="home-progress-result">
            {current.days && previousDays
              ? delta === 0
                ? t(
                    "和前四週的每日平均相近",
                    "About the same as the previous four weeks",
                  )
                : delta < 0
                  ? t(
                      `每個記錄日少 ${grams(-delta)}`,
                      `${grams(-delta)} less per logged day`,
                    )
                  : t(
                      `每個記錄日多 ${grams(delta)}`,
                      `${grams(delta)} more per logged day`,
                    )
              : t(
                  "有本週與先前的紀錄後就能比較。",
                  "Log this week and an earlier week to compare.",
                )}
          </p>
        </div>
        <HabitTree logDays={current.days} />
      </div>
      {(previousDays > 0 || current.days > 0) && (
        <p className="text-sm">
          {t("每個記錄日的平均", "Average per logged day")}
        </p>
      )}
      <Compare
        rows={[
          ...(previousDays > 0
            ? [
                {
                  label: t("前四週", "Previous four weeks"),
                  value: previousAverage,
                  text: grams(previousAverage),
                },
              ]
            : []),
          ...(current.days > 0
            ? [
                {
                  label: t("本週", "This week"),
                  value: currentAverage,
                  text: grams(currentAverage),
                  tone:
                    previousDays > 0 && currentAverage < previousAverage
                      ? "good"
                      : "",
                },
              ]
            : []),
        ]}
      />
      <p className="text-sm">{coverage(current)}</p>
      <details>
        <summary>{t("各原因與各週紀錄", "By cause and by week")}</summary>
        <dl className="home-comparison">
          {rows.map((row) => (
            <div key={row.cause}>
              <dt>{labels[row.cause]}</dt>
              <dd>
                {(
                  [
                    { label: t("本週", "This week"), value: row.current },
                    { label: t("前四週", "Prior four"), value: row.previous },
                  ] as const
                ).map(({ label, value }, index) => (
                  <div className="home-comparison-line" key={label}>
                    <span>{label}</span>
                    <div className="home-track" aria-hidden="true">
                      <div
                        data-period={index}
                        style={{ width: `${((value ?? 0) / max) * 100}%` }}
                      />
                    </div>
                    <b>
                      {value === null ? t("無紀錄", "No log") : grams(value)}
                    </b>
                  </div>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm">
          {t(
            "以上比較每個有紀錄日的平均。確認零剩食的日子以零計，沒紀錄的日子不計。",
            "Averages use logged days, including confirmed zero days. Unlogged days are excluded.",
          )}
        </p>
        <ul className="home-weeks mt-2">
          {[current, ...earlier].map((week) => (
            <li className="home-week text-sm" key={week.start}>
              <b>{week === current ? t("本週", "This week") : week.start}</b>
              <p>{coverage(week)}</p>
              {week.grams && (
                <p>
                  {causes
                    .map(
                      (cause) =>
                        `${labels[cause]} ${grams(week.grams?.[cause] ?? 0)}`,
                    )
                    .join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
