import type { OverviewData } from "@/types/overview";
import { averageTokens, count, duration, percentage, tokenCount } from "@/lib/formatters";
import { Money } from "@/components/cost";
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";

type Comparison = OverviewData["comparison"];
export type Metric = keyof NonNullable<Comparison>["metrics"];
export function MetricComparison({
  comparison,
  metric,
  compact,
}: {
  compact?: boolean;
  comparison: Comparison;
  metric: Metric;
}) {
  if (!comparison) return null;
  const { start, end, timezone } = comparison.period;
  const { previous, changePercent: change, partial } = comparison.metrics[metric];
  const dates = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: timezone,
  });
  const value =
    typeof previous === "string" ? (
      metric === "estimatedCost" || metric === "cacheSavings" ? (
        <Money value={previous} />
      ) : metric === "average" ? (
        averageTokens(previous)
      ) : (
        tokenCount(previous)
      )
    ) : metric === "averageDuration" ? (
      duration(previous)
    ) : metric.endsWith("Ratio") || metric.endsWith("Coverage") ? (
      percentage(previous)
    ) : (
      count(previous)
    );
  const changeLabel = (
    <span>
      {change === null
        ? "Change N/A"
        : (change > 0 ? "↑ " : change < 0 ? "↓ " : "→ ") + percentage(Math.abs(change))}{" "}
      {partial && "· Partial"}
    </span>
  );
  if (compact)
    return (
      <details>
        <summary>{change === null ? "Compare periods" : <>{changeLabel} vs previous</>}</summary>
        <div>
          Previous <span className="mono">{value}</span>
          {partial && " · Partial data"}
        </div>
        {start !== null && end !== null && <div>{dates.formatRange(start, end - 1)}</div>}
      </details>
    );
  return (
    <div className="grid w-full gap-1 border-t mt-2 pt-2 text-xs font-normal tracking-normal break-words">
      {changeLabel}
      <span className="break-all">Previous {value}</span>
      {start !== null && end !== null && <span>{dates.formatRange(start, end - 1)}</span>}
    </div>
  );
}
export function CacheNote({ cache }: { cache: OverviewData["metrics"]["cache"] }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="cursor-help underline decoration-dotted underline-offset-2"
          />
        }
      >
        {cache.partial ? "Partial · " : ""}Input events
      </TooltipTrigger>
      <TooltipContent>
        {count(cache.eligibleEvents)} eligible · {count(cache.excludedEvents)} excluded
      </TooltipContent>
    </Tooltip>
  );
}
