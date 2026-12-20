import { causes, day } from "../core";
import { wasteWeeks } from "../home-core";
import { weight, type View } from "../ui";
import { causeLabels } from "./foods";

function HabitTree({ logDays }: { logDays: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 144 116" className="home-tree">
      <circle cx="72" cy="56" r="50" fill="#eef3e2" />
      <path
        d="M20 101 Q72 91 124 101"
        fill="none"
        stroke="#617855"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M72 97 Q74 82 69 66"
        fill="none"
        stroke="#75583d"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {logDays >= 1 && (
        <path
          className="tree-growth"
          d="M72 82 C55 80 44 73 45 61 C59 61 70 66 72 82Z"
          fill="#57804b"
        />
      )}
      {logDays >= 2 && (
        <path
          className="tree-growth"
          d="M71 77 C74 59 83 54 98 54 C96 67 87 75 71 77Z"
          fill="#91ae64"
        />
      )}
      {logDays >= 3 && (
        <path
          className="tree-growth"
          d="M70 70 C58 56 60 42 72 31 C81 45 81 58 70 70Z"
          fill="#3e6d4e"
        />
      )}
      {logDays >= 5 && (
        <path
          className="tree-growth"
          d="M74 56 C81 44 89 43 100 44 C97 54 85 59 74 56Z"
          fill="#729857"
        />
      )}
      {logDays >= 7 && (
        <path
          className="tree-growth"
          d="M66 58 C54 52 49 43 49 34 C60 36 68 45 66 58Z"
          fill="#729857"
        />
      )}
      <path
        d="M47 98 L38 91 M101 98 L107 90"
        stroke="#91ae64"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Progress({ t, data }: Pick<View, "t" | "data">) {
  const weeks = wasteWeeks(data.waste, day());
  const labels = causeLabels(t);
  const max = Math.max(
    1,
    ...weeks.map((week) =>
      week.grams ? Math.max(...Object.values(week.grams)) : 0,
    ),
  );
  return (
    <section className="card space-y-4">
      <div className="home-progress-head">
        <div>
          <h2>{t("每週記錄的剩食", "Waste logged by week")}</h2>
          <p className="text-sm mt-2">
            {t(
              "從週一算起。比較時要看記錄天數，這週也可能還沒過完。沒有紀錄的日子，無法區分零剩食或忘了記。",
              "Weeks start on Monday. Check how many days were logged before comparing weeks. This week may still be in progress. A day with no entry could be waste-free or simply unlogged.",
            )}
          </p>
          <p className="text-sm mt-2">
            {t(
              `本週記錄 ${weeks[0].days} 天。小樹隨記錄天數成長。`,
              `${weeks[0].days} of 7 days logged this week. The tree grows as you log on more days.`,
            )}
          </p>
        </div>
        <HabitTree logDays={weeks[0].days} />
      </div>
      <ol className="home-weeks">
        {weeks.map((week, index) => (
          <li
            className={index === 0 ? "home-week current" : "home-week"}
            key={week.start}
          >
            <div className="home-week-date">
              <b>{index === 0 ? t("本週", "This week") : week.start}</b>
              <small>
                {index === 0 && <>{week.start} · </>}
                {t(`${week.days} 天有紀錄`, `${week.days} days logged`)}
              </small>
            </div>
            {week.grams ? (
              <dl className="home-week-bars">
                {causes.map((cause) => {
                  const grams = week.grams?.[cause] ?? 0;
                  return (
                    <div key={cause}>
                      <dt>{labels[cause]}</dt>
                      <dd>
                        <span>
                          {grams
                            ? weight(grams)
                            : t("無此類紀錄", "No entries")}
                        </span>
                        <div className="home-track" aria-hidden="true">
                          <div
                            data-cause={cause}
                            style={{ width: `${(grams / max) * 100}%` }}
                          />
                        </div>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            ) : (
              <p className="text-sm">{t("無剩食紀錄", "No waste entries")}</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
