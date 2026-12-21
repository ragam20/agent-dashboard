import {
  Bar,
  BarChart,
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TableCell, TableRow } from "@/components/ui/table";
import type { OverviewData } from "@/types/overview";
import type { AnalyticsData } from "@/types/analytics";
import { catalog } from "@/types/agent";
import { useDashboard } from "@/hooks/use-dashboard";
import { money, compact, tokenCount } from "@/lib/formatters";
import { Empty, DashboardTable } from "./dashboard";

const agents = [
  { id: "codex", color: "var(--chart-codex)", dash: undefined },
  { id: "claude-code", color: "var(--chart-claude)", dash: "6 4" },
  { id: "grok", color: "var(--chart-grok)", dash: "2 3" },
  { id: "gemini", color: "var(--chart-gemini)", dash: "9 3 2 3" },
] as const;
const intervals = { hour: "Hourly", day: "Daily", week: "Weekly", month: "Monthly" };

export function Trend({
  period,
  trend,
  cost = false,
  bars = false,
}: {
  period: OverviewData["period"];
  trend: OverviewData["trend"] | AnalyticsData["cost"]["trend"];
  cost?: boolean;
  bars?: boolean;
}) {
  const { params } = useDashboard();
  const selected = params.get("agent");
  const series = agents
    .filter(({ id }) => (selected ? id === selected : trend.some((point) => point.byAgent[id])))
    .map((item) => ({ ...item, label: catalog[item.id].name }));
  const { granularity, timezone } = period;
  const title = bars
    ? intervals[granularity] + " token usage"
    : cost
      ? "Estimated cost trend"
      : "Token usage trend";
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    ...(granularity === "hour"
      ? { hour: "numeric" }
      : granularity === "month"
        ? { month: "short", year: "2-digit" }
        : { month: "short", day: "numeric" }),
  });
  const timestamp = (at: number) =>
    new Date(at).toLocaleString("en-US", {
      timeZone: timezone,
      dateStyle: "medium",
      timeStyle: granularity === "hour" ? "short" : undefined,
      hourCycle: "h23",
    });
  const points = trend.map(({ at, byAgent }) => ({
    at,
    ...Object.fromEntries(
      series.map(({ id }) => {
        const raw = byAgent[id]?.value;
        return [id, raw == null ? null : Number(raw)];
      }),
    ),
  }));
  const exact = (i: number, id: (typeof agents)[number]["id"]) => {
    const value = trend[i].byAgent[id];
    if (value?.value == null) return "N/A";
    return (
      (cost ? "$" + value.value : tokenCount(value.value)) + (value.partial ? " (partial)" : "")
    );
  };
  const Chart = bars ? BarChart : LineChart;
  const tick = { fill: "var(--on-surface)", fontSize: 12 };
  return (
    <figure className="usage-chart min-w-0">
      <figcaption>
        <h2>{title}</h2>
        <div className="chart-key">
          {series.map(({ id, label, color, dash }) => (
            <span key={id}>
              {bars ? (
                <i className="bar-key" aria-hidden style={{ background: color }} />
              ) : (
                <svg width="26" height="8" aria-hidden>
                  <path d="M0 4H26" stroke={color} strokeWidth="2" strokeDasharray={dash} />
                </svg>
              )}
              {label}
            </span>
          ))}
        </div>
      </figcaption>
      {!points.length ? (
        <Empty title="No token usage in this period" hint="Try a different date range or filter." />
      ) : (
        <>
          <div className="chart-scroll">
            <div style={{ minWidth: points.length * (bars ? Math.max(18, series.length * 8) : 6) }}>
              <ResponsiveContainer width="100%" height={240}>
                <Chart
                  data={points}
                  margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
                  barGap={series.length > 2 ? 2 : 4}
                  barCategoryGap="21%"
                  accessibilityLayer
                  title={title + (cost ? " (USD)" : " (tokens)")}
                >
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="at"
                    tickFormatter={(at) => label.format(at)}
                    tickLine={false}
                    axisLine={{ stroke: "var(--control-border)" }}
                    minTickGap={14}
                    tickMargin={10}
                    tick={tick}
                  />
                  <YAxis
                    width={cost ? 72 : 52}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={cost}
                    tickFormatter={cost ? money : compact}
                    tick={tick}
                  />
                  <Tooltip
                    filterNull={false}
                    isAnimationActive={false}
                    cursor={
                      bars ? { fill: "var(--secondary)" } : { stroke: "var(--control-border)" }
                    }
                    content={({ active, activeIndex }) => {
                      const i = Number(activeIndex);
                      return active && points[i] ? (
                        <div role="status" className="chart-tip">
                          <strong>{timestamp(points[i].at)}</strong>
                          {series.map(({ id, label }) => (
                            <div key={id}>
                              {label}{" "}
                              <span className="mono">
                                {exact(i, id)}
                                {!cost && trend[i].byAgent[id]?.value != null && " tokens"}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null;
                    }}
                  />
                  {series.map(({ id, label, color, dash }) =>
                    bars ? (
                      <Bar
                        key={id}
                        name={label}
                        dataKey={id}
                        fill={color}
                        maxBarSize={44}
                        isAnimationActive={false}
                      />
                    ) : (
                      <Line
                        key={id}
                        name={label}
                        dataKey={id}
                        stroke={color}
                        strokeWidth={2}
                        strokeDasharray={dash}
                        dot={{ r: 3, fill: "var(--surface)", strokeDasharray: "none" }}
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    ),
                  )}
                </Chart>
              </ResponsiveContainer>
            </div>
          </div>
          <details className="chart-data">
            <summary>View chart data</summary>
            <div className="max-h-60 overflow-auto">
              <DashboardTable
                title={title}
                headers={[
                  "Period (" + timezone + ")",
                  ...series.map(({ label }) => "#" + label + (cost ? " (USD)" : " tokens")),
                ]}
              >
                {points.map(({ at }, i) => (
                  <TableRow key={at}>
                    <TableCell className="mono">{timestamp(at)}</TableCell>
                    {series.map(({ id }) => (
                      <TableCell key={id} className="numeric mono">
                        {exact(i, id)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </DashboardTable>
            </div>
          </details>
        </>
      )}
    </figure>
  );
}
