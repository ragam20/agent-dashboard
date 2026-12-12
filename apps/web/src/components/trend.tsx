import {
  AreaChart,
  Area,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TableCell, TableRow } from "@/components/ui/table";

import type { OverviewData } from "@/types/overview";
import { money, compact, tokenCount } from "@/lib/formatters";
import { Empty, DashboardTable } from "./dashboard";

type Point =
  OverviewData["trend"][number] | { at: number; estimatedCost: string | null; partial: boolean };
export function Trend({
  period,
  trend,
  cost = false,
}: {
  period: OverviewData["period"];
  trend: Point[];
  cost?: boolean;
}) {
  if (!trend.length)
    return (
      <Empty title="No token usage in this period" hint="Try a different date range or filter." />
    );
  const { granularity, timezone } = period;
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    ...(granularity === "hour"
      ? { hour: "numeric" }
      : granularity === "month"
        ? { month: "short", year: "numeric" }
        : { month: "short", day: "numeric" }),
  });
  const timestamp = (at: number) =>
    new Date(at).toLocaleString("en-US", { timeZone: timezone, timeZoneName: "short" });
  const points = trend.map((row) => {
    const raw = "tokens" in row ? row.tokens : row.estimatedCost;
    return {
      ...row,
      label: label.format(row.at),
      value: raw === null ? null : Number(raw),
      exact: raw === null ? "N/A" : cost ? "$" + raw : tokenCount(raw),
    };
  });
  const format = cost ? money : compact;
  const title = cost ? "Estimated API cost" : "Total tokens";
  return (
    <figure className="min-w-0">
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            minTickGap={16}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            width={58}
            tickLine={false}
            axisLine={false}
            tickFormatter={format}
            tick={{ fontSize: 11 }}
          />
          <Tooltip
            filterNull={false}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload;
              return active && point ? (
                <div className="rounded-lg border bg-card p-3 text-xs">
                  {timestamp(point.at)}
                  <br />
                  {title} · {point.exact} {point.partial ? "(partial)" : ""}
                </div>
              ) : null;
            }}
          />
          <Area
            type="linear"
            dataKey="value"
            name={title}
            stroke="var(--primary)"
            strokeWidth={2}
            fill="var(--accent)"
            fillOpacity={0.85}
            connectNulls={false}
            dot={points.length <= 12 || points.some((point) => point.value === null)}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
      <figcaption className="mt-2 text-xs muted">
        <span className="mr-2 inline-block h-1 w-4 rounded bg-primary align-middle" />
        {title}
        {points.some((point) => point.partial) && (
          <span className="partial"> · Incomplete data</span>
        )}
        <details className="mt-2">
          <summary>View chart data</summary>
          <div className="max-h-60 overflow-auto">
            <DashboardTable title={title} headers={["Period", "#" + title]}>
              {points.map((point) => (
                <TableRow key={point.at}>
                  <TableCell>{timestamp(point.at)}</TableCell>
                  <TableCell className="numeric">
                    {point.value === null ? "N/A" : point.exact}{" "}
                    {point.partial && point.value !== null ? "partial" : ""}
                  </TableCell>
                </TableRow>
              ))}
            </DashboardTable>
          </div>
        </details>
      </figcaption>
    </figure>
  );
}
