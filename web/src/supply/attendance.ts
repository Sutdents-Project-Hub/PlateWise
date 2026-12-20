type Lunch = {
  date: string;
  people: number;
  event: boolean;
  pending?: boolean;
};
type Target = Pick<Lunch, "date" | "event">;
const methods = [
  "five",
  "twenty",
  "last",
  "weekday",
  "event",
  "blend",
] as const;
type Method = (typeof methods)[number] | "fallback";
const avg = (values: number[]) =>
  Math.round(values.reduce((a, b) => a + b, 0) / values.length);
const weekday = (m: Target) => new Date(m.date).getUTCDay();

// Matches research/supply_attendance.py. Score candidates only after prediction.
export function attendance(meals: Lunch[], target: Target) {
  const rows = meals
    .filter((m) => !m.pending && m.date < target.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  const predicted = new Map<string, number>();
  const errors: { event: boolean; miss: number }[] = [];
  const losses: number[][] = [];
  const totals = methods.map(() => 0);
  function step(i: number, next: Target) {
    const recent = rows.slice(Math.max(0, i - 20), i);
    const counts = recent.map((m) => m.people);
    const last = counts.at(-1) ?? 0;
    let method: Method = "fallback",
      people = last;
    if (i >= 5) {
      const five = avg(counts.slice(-5));
      const dow = weekday(next);
      const same = recent
        .filter((m) => weekday(m) === dow)
        .map((m) => m.people);
      const like = recent
        .filter((m) => m.event === next.event)
        .map((m) => m.people);
      const options = [
        five,
        avg(counts),
        last,
        same.length >= 2 ? avg(same) : five,
        like.length >= 3 ? avg(like) : five,
        avg([five, last]),
      ];
      const best =
        losses.length >= 10 ? totals.indexOf(Math.min(...totals)) : 0;
      const thin =
        (methods[best] === "weekday" && same.length < 2) ||
        (methods[best] === "event" && like.length < 3);
      method = thin ? "five" : methods[best];
      people = options[best];
      if (i < rows.length) {
        const actual = rows[i].people;
        const loss = options.map((p) => Math.abs(actual - p));
        losses.push(loss);
        const removed = losses.length > 60 ? losses.shift() : undefined;
        totals.forEach((_, j) => (totals[j] += loss[j] - (removed?.[j] ?? 0)));
        errors.push({ event: next.event, miss: Math.abs(actual - people) });
      }
    }
    return { people, method };
  }
  for (let i = 1; i < rows.length; i++)
    predicted.set(rows[i].date, step(i, rows[i]).people);
  const result = step(rows.length, target);
  // Like the forecast, prefer errors from the same kind of day.
  const recent = errors.slice(-60);
  const alike = recent.filter((e) => e.event === target.event);
  const sorted = (alike.length >= 20 ? alike : recent)
    .map((e) => e.miss)
    .sort((a, b) => a - b);
  const radius =
    sorted.length >= 5
      ? sorted[Math.ceil(0.8 * (sorted.length + 1)) - 1]
      : null;
  // The forecast also calls history stale after 60 days.
  const latest = rows.at(-1)?.date;
  const stale =
    !!latest && Date.parse(target.date) - Date.parse(latest) > 60 * 86400000;
  const range =
    radius === null || stale
      ? null
      : {
          low: Math.max(1, result.people - radius),
          high: result.people + radius,
        };
  return { ...result, range, predicted, latest, stale };
}
