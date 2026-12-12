import { TZDate, tz } from "@date-fns/tz";
import {
  startOfDay,
  startOfMonth,
  startOfWeek,
  parseISO,
  addDays,
  addMonths,
  addWeeks,
  addHours,
  differenceInCalendarDays,
} from "date-fns";
import type { DashboardQuery } from "../../types/dashboard.dto.ts";

export function period(q: DashboardQuery, now: number) {
  const zone = tz(q.timezone);
  const today = startOfDay(zone(now));
  const date = (value: string) => parseISO(value, { in: zone });
  if (q.range === "all") return null;
  const start =
    q.range === "custom"
      ? date(q.from!)
      : q.range === "month"
        ? startOfMonth(today)
        : addDays(today, q.range === "today" ? 0 : q.range === "last30" ? -29 : -6);
  const last = q.range === "custom" ? date(q.to!) : today;
  return { start: +startOfDay(start), end: +startOfDay(addDays(last, 1)) };
}
export type Period = ReturnType<typeof period>;

export function calendar(
  bounds: Period,
  timezone: string,
  first: number | null,
  last: number | null,
) {
  const day = (at: number) => startOfDay(new TZDate(at, timezone));
  const start = bounds?.start ?? (first === null ? null : +day(first));
  const end = bounds?.end ?? (last === null ? null : +startOfDay(addDays(day(last), 1)));
  const days = start === null || end === null ? 0 : differenceInCalendarDays(day(end), day(start));
  const granularity = days === 1 ? "hour" : days <= 30 ? "day" : days <= 90 ? "week" : "month";
  const starts: number[] = [];
  if (start !== null && end !== null) {
    const initial = day(start);
    let at =
      granularity === "week"
        ? startOfWeek(initial, { weekStartsOn: 1 })
        : granularity === "month"
          ? startOfMonth(initial)
          : initial;
    while (+at < end) {
      starts.push(+at);
      at =
        granularity === "hour"
          ? addHours(at, 1)
          : startOfDay(
              granularity === "day"
                ? addDays(at, 1)
                : granularity === "week"
                  ? addWeeks(at, 1)
                  : addMonths(at, 1),
            );
    }
  }
  return { period: { start, end, timezone, granularity }, starts };
}

export function previousPeriod(bounds: Period, timezone: string): Period {
  if (!bounds) return null;
  const start = new TZDate(bounds.start, timezone);
  const days = differenceInCalendarDays(new TZDate(bounds.end, timezone), start);
  return { start: +startOfDay(addDays(start, -days)), end: bounds.start };
}
