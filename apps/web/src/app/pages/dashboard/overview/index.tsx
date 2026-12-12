import { Panel } from "@/components/dashboard";
import { Filters } from "@/components/filters";
import { Trend } from "@/components/trend";
import { OverviewMetrics } from "@/features/dashboard/components/overview-metrics";
import { RunningSessions } from "@/features/dashboard/components/running-sessions";
import { Rankings } from "@/features/dashboard/components/rankings";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";
import { useOverview } from "@/features/dashboard/hooks/use-overview";

export default function Overview() {
  const query = useOverview();
  const data = query.data;
  return (
    <>
      <Filters />
      <QueryState query={query} mode="overview" />
      {data && (
        <>
          <Coverage coverage={data.coverage} />
          {data.coverage.hasMatchingData && (
            <OverviewMetrics metrics={data.metrics} comparison={data.comparison} />
          )}
          <div className="overview-grid">
            <Panel title="Token usage" description="Input, output, and cache tokens over time.">
              <Trend period={data.period} trend={data.trend} />
            </Panel>
            <RunningSessions running={data.running} />
          </div>
          {data.coverage.hasMatchingData && <Rankings {...data} />}
        </>
      )}
    </>
  );
}
