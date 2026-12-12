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
import { buckets, timestamp } from "@/lib/dates";
import { useDashboard } from "@/hooks/use-dashboard";
import { usageMetrics } from "@/lib/pricing";
import { money, compact } from "@/lib/formatters";
import { Empty, DashboardTable } from "./dashboard";

export function Trend({ cost = false }: { cost?: boolean }) {
  const { scope, prices, period } = useDashboard();
  const points = buckets(scope.usage, period).map(({ at, label, rows }) => {
    const metrics = usageMetrics(rows, prices);
    const value =
      cost && rows.length ? (metrics.cost === null ? null : Number(metrics.cost)) : metrics.tokens;
    return { at, label, value, partial: cost ? metrics.partial : metrics.unknown.size > 0 };
  });
  if (!scope.usage.length) return <Empty />;
  if (cost && !scope.usage.some((row) => usageMetrics([row], prices).cost !== null)) {
    return (
      <Empty
        title="Price not configured"
        hint="Add effective rates in Models to see estimates for this period."
      />
    );
  }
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
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload;
              return active && point ? (
                <div className="rounded-lg border bg-card p-3 text-xs">
                  {timestamp(point.at)}
                  <br />
                  {title} · {format(point.value)} {point.partial ? "(partial)" : ""}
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
            dot={points.length <= 12}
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
                    {point.value === null ? "N/A" : format(point.value)}{" "}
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
