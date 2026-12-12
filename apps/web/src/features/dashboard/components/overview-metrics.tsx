import { MetricComparison, CacheNote, type Metric } from "./metric-comparison";
import { EstimatedCost, CacheSavings, PricingCoverage, ConfigurePricing } from "@/components/cost";
import {
  Activity,
  DollarSign,
  PiggyBank,
  ArrowLeftRight,
  Database,
  Layers,
  SquareTerminal,
  Wrench,
} from "lucide-react";
import { Stat } from "@/components/dashboard";
import { count, percentage, tokenCount } from "@/lib/formatters";
import type { OverviewData } from "@/types/overview";

export function OverviewMetrics({
  metrics: m,
  comparison,
}: Pick<OverviewData, "metrics" | "comparison">) {
  const delta = (metric: Metric) =>
    comparison && <MetricComparison metric={metric} comparison={comparison} />;
  return (
    <div className="stat-grid stat-grid--overview">
      <Stat
        label="Total tokens"
        value={<span className="break-all">{tokenCount(m.tokens.total)}</span>}
        icon={Layers}
        note={
          <>
            {m.tokens.partial && <span className="partial">Partial</span>}
            {delta("tokens")}
          </>
        }
      />
      <Stat
        label="Estimated cost"
        value={<EstimatedCost cost={m.cost} />}
        icon={DollarSign}
        note={
          <div className="flex gap-2 flex-wrap">
            <PricingCoverage cost={m.cost} />
            <ConfigurePricing cost={m.cost} />
            {delta("estimatedCost")}
          </div>
        }
      />
      <Stat
        label="Total sessions"
        note={delta("sessions")}
        value={count(m.sessions)}
        icon={SquareTerminal}
      />
      <Stat
        label="Total turns"
        note={delta("turns")}
        value={count(m.turns)}
        icon={ArrowLeftRight}
      />
      <Stat label="Tool calls" note={delta("toolCalls")} value={count(m.toolCalls)} icon={Wrench} />
      <Stat
        label="Cache hit ratio"
        note={
          <>
            <CacheNote cache={m.cache} />
            {delta("cacheHitRatio")}
          </>
        }
        value={percentage(m.cacheHitRatio)}
        icon={Database}
      />
      <Stat
        label="Cache savings"
        note={delta("cacheSavings")}
        icon={PiggyBank}
        value={<CacheSavings cost={m.cost} />}
      />
      <Stat
        label="Running sessions"
        value={count(m.runningSessions)}
        icon={Activity}
        note="Across all dates"
      />
    </div>
  );
}
