import { ordered, rank, totals, weighed, type Space } from "../core";
import { impact } from "../rescue-core";
import { assess } from "../review/findings";
import type { T } from "../ui";

export type ReportWeeks = 4 | 8;

function offset(date: string, days: number) {
  // ISO calendar dates, independent of elapsed hours and daylight saving.
  const shifted = new Date(date + "T00:00:00Z");
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

export function schoolReport(
  data: Pick<Space, "meals" | "surplus" | "trials" | "readings">,
  end: string,
  weeks: ReportWeeks,
) {
  const start = offset(end, 1 - weeks * 7);
  const priorEnd = offset(start, -1);
  const priorStart = offset(start, -weeks * 7);
  const within = (date: string) => date >= start && date <= end;
  const current = data.meals.filter((meal) => within(meal.date));
  const ready = weighed(current);
  const prior = weighed(
    data.meals.filter(
      (meal) => meal.date >= priorStart && meal.date <= priorEnd,
    ),
  );
  const summary = totals(ready);
  // Too few lunches of either kind would say more about one day than the kind.
  const events = ready.filter((meal) => meal.event);
  const regular = ready.filter((meal) => !meal.event);
  const perDiner = (meals: typeof ready) => {
    const { unserved, people } = totals(meals);
    return unserved / people;
  };
  const kinds =
    events.length >= 3 && regular.length >= 3
      ? {
          events: events.length,
          regular: regular.length,
          event: perDiner(events),
          usual: perDiner(regular),
        }
      : null;
  const weekly = Array.from({ length: weeks }, (_, index) => {
    const first = offset(start, index * 7);
    const last = offset(first, 6);
    return {
      first,
      last,
      total: totals(
        ready.filter((meal) => meal.date >= first && meal.date <= last),
      ),
    };
  });
  const handovers = impact(
    data.surplus.filter((entry) => {
      if (!entry.closed) return false;
      const closed = new Date(entry.closed);
      return within(
        [
          closed.getFullYear(),
          String(closed.getMonth() + 1).padStart(2, "0"),
          String(closed.getDate()).padStart(2, "0"),
        ].join("-"),
      );
    }),
  );
  const trials = data.trials
    .flatMap((plan) => {
      const { count, result } = assess(data.meals, plan);
      if (!result) return [];
      const completed = ordered(result.after)[0]?.date;
      if (!completed || !within(completed)) return [];
      return [{ plan, completed, count, result }];
    })
    .sort((a, b) => b.completed.localeCompare(a.completed));

  const readyIds = new Set(ready.map((meal) => meal.id));
  for (const { result } of trials)
    for (const meal of [...result.before, ...result.after])
      readyIds.add(meal.id);

  return {
    start,
    end,
    priorStart,
    priorEnd,
    weighed: ready.length,
    pending: current.length - ready.length,
    priorCount: prior.length,
    previous: prior.length >= 5 ? totals(prior) : null,
    summary,
    kinds,
    weekly,
    dishes: rank(ready)
      .filter((dish) => dish.waste > 0)
      .slice(0, 3),
    trials,
    handovers,
    simulated: data.readings.some(
      (reading) => reading.source === "simulated" && readyIds.has(reading.meal),
    ),
  };
}

// Tab separated, so that it pastes into a spreadsheet one value per cell.
export function dailyWeights(
  data: Parameters<typeof schoolReport>[0],
  end: string,
  weeks: ReportWeeks,
  t: T,
  simulated: boolean,
) {
  const report = schoolReport(data, end, weeks);
  const kilos = (grams: number) => String(grams / 1000);
  const rows = ordered(
    data.meals.filter((meal) => meal.date >= report.start && meal.date <= end),
  )
    .reverse()
    .map((meal) => {
      const { unserved, plate, waste } = totals([meal]);
      return [
        meal.date,
        meal.people,
        // Blank, not zero, until the waste is weighed.
        ...(meal.pending
          ? ["", "", "", t("待秤重", "Awaiting weighing")]
          : [kilos(unserved), kilos(plate), kilos(waste), ""]),
      ];
    });
  return [
    ...(simulated || report.simulated
      ? [[t("模擬資料", "Simulated data")]]
      : []),
    [
      t("日期", "Date"),
      t("用餐人數", "Diners"),
      t("未供應(kg)", "Unserved (kg)"),
      t("餐盤剩食(kg)", "Plate waste (kg)"),
      t("合計(kg)", "Total (kg)"),
      t("備註", "Note"),
    ],
    ...rows,
  ]
    .map((row) => row.join("\t"))
    .join("\n");
}

export type SchoolReportData = ReturnType<typeof schoolReport>;
