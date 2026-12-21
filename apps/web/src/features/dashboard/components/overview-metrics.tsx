import { MetricComparison, CacheNote, type Metric } from "./metric-comparison";
import { EstimatedCost, CacheSavings, PricingCoverage, ConfigurePricing } from "@/components/cost";
import { Activity, PiggyBank, ArrowLeftRight, Database, Wrench } from "lucide-react";
import { Stat } from "@/components/dashboard";
import { count, percentage, tokenCount } from "@/lib/formatters";
import type { OverviewData } from "@/types/overview";

type Props = Pick<OverviewData, "metrics" | "comparison">;

export function OverviewMetrics({ metrics: m, comparison }: Props) {
  const delta = (metric: Metric) =>
    comparison && <MetricComparison metric={metric} comparison={comparison} compact />;
  const hasTokens = [m.tokens.input, m.tokens.output, m.tokens.cacheRead, m.tokens.cacheWrite].some(
    (n) => n !== null,
  );
  return (
    <dl className="overview-metrics">
      <div>
        <dt>Estimated cost</dt>
        <dd className="stat-value mono text-primary">
          <EstimatedCost cost={m.cost} />
        </dd>
        <dd className="stat-note">
          {delta("estimatedCost")}
          <ConfigurePricing cost={m.cost} />
        </dd>
      </div>
      <div>
        <dt>Total tokens</dt>
        <dd className="stat-value mono">{hasTokens ? tokenCount(m.tokens.total) : "N/A"}</dd>
        <dd className="stat-note">
          {m.tokens.partial && <span className="partial">Partial</span>}
          {delta("tokens")}
        </dd>
      </div>
      <div>
        <dt>Sessions</dt>
        <dd className="stat-value mono">{count(m.sessions)}</dd>
        <dd className="stat-note">{delta("sessions")}</dd>
      </div>
    </dl>
  );
}

export function AdditionalMetrics({ metrics: m, comparison }: Props) {
  const delta = (metric: Metric) =>
    comparison && <MetricComparison metric={metric} comparison={comparison} />;
  return (
    <div className="stat-grid stat-grid--three">
      <Stat
        label="Pricing coverage"
        icon={PiggyBank}
        value={<PricingCoverage cost={m.cost} />}
        note={delta("pricingCoverage")}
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
