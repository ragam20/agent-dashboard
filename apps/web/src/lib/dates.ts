import {
  addDays,
  addHours,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfHour,
  startOfMonth,
  startOfWeek,
} from "date-fns";

export const presets = {
  today: "Today",
  last7: "Last 7 days",
  last30: "Last 30 days",
  month: "This month",
  all: "All time",
  custom: "Custom range",
};
export type Period = { start: number; end: number };
export const dateKey = (at: number) => format(at, "yyyy-MM-dd");
export const timestamp = (at: number) => format(at, "MMM d, yyyy, HH:mm");
export const inPeriod = (at: number, period: Period | null) =>
  !period || (at >= period.start && at < period.end);
export function periodFor(params: URLSearchParams, now: number): Period | null {
  const today = startOfDay(now);
  const end = +addDays(today, 1);
  switch (params.get("range")) {
    case "all":
      return null;
    case "month":
      return { start: +startOfMonth(today), end };
    case "today":
      return { start: +today, end };
    case "last30":
      return { start: +addDays(today, -29), end };
    case "custom": {
      const from = params.get("from") ?? "";
      const to = params.get("to") ?? "";
      const date = /^\d{4}-\d{2}-\d{2}$/;
      if (!date.test(from) || !date.test(to)) break;
      const start = parseISO(from);
      const last = parseISO(to);
      if (isValid(start) && isValid(last) && start <= last)
        return { start: +startOfDay(start), end: +addDays(startOfDay(last), 1) };
    }
  }
  return { start: +addDays(today, -6), end };
}
export function previous(period: Period) {
  return {
    start: +addDays(period.start, -differenceInCalendarDays(period.end, period.start)),
    end: period.start,
  };
}

export function buckets<T extends { at: number }>(records: T[], period: Period | null) {
  if (!records.length) return [];
  const times = records.map((row) => row.at);
  const start = period?.start ?? +startOfDay(Math.min(...times));
  const end = period?.end ?? +addDays(startOfDay(Math.max(...times)), 1);
  const days = differenceInCalendarDays(end, start);
  const hourly = days === 1;
  const advance = hourly ? addHours : days <= 30 ? addDays : days <= 90 ? addWeeks : addMonths;
  const align = (at: number) =>
    +(hourly
      ? startOfHour(at)
      : days <= 30
        ? startOfDay(at)
        : days <= 90
          ? startOfWeek(at, { weekStartsOn: 1 })
          : startOfMonth(at));
  const groups = new Map<number, T[]>();
  for (let at = align(start); at < end; at = +advance(at, 1)) groups.set(at, []);
  records.forEach((row) => groups.get(align(row.at))?.push(row));
  return Array.from(groups, ([at, rows]) => ({
    at,
    rows,
    label: format(at, hourly ? "HH:mm" : days > 90 ? "MMM yy" : "MMM d"),
  }));
}
