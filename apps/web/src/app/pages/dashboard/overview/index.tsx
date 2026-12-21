import { More } from "@/components/dashboard";
import { Trend } from "@/components/trend";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import {
  OverviewMetrics,
  AdditionalMetrics,
} from "@/features/dashboard/components/overview-metrics";
import { RunningSessions } from "@/features/dashboard/components/running-sessions";
import { Rankings } from "@/features/dashboard/components/rankings";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";
import { useOverview } from "@/features/dashboard/hooks/use-overview";
import { SessionsTable } from "@/features/sessions/components/sessions-table";
import { useSessions } from "@/features/sessions/hooks/use-sessions";

export default function Overview() {
  const { link } = useDashboard();
  const query = useOverview();
  const recent = useSessions(true);
  const data = query.data;
  return (
    <>
      <QueryState query={query} mode="overview" />
      {data && (
        <>
          <Coverage coverage={data.coverage} />
          {data.coverage.hasMatchingData && (
            <>
              <div className="overview-grid">
                <OverviewMetrics metrics={data.metrics} comparison={data.comparison} />
                <Trend period={data.period} trend={data.trend} bars />
              </div>
              <section>
                <div className="panel-head">
                  <h2>Recent sessions</h2>
                  <More to={link(paths.sessions)}>View all sessions</More>
                </div>
                <QueryState query={recent} mode="list" />
                {recent.data && <SessionsTable items={recent.data.items} recent />}
              </section>
            </>
          )}
          {data.coverage.hasHistory && (
            <details className="additional">
              <summary>Additional metrics</summary>
              <div className="page-content">
                {data.coverage.hasMatchingData && (
                  <AdditionalMetrics metrics={data.metrics} comparison={data.comparison} />
                )}
                <RunningSessions running={data.running} />
                {data.coverage.hasMatchingData && <Rankings {...data} />}
              </div>
            </details>
          )}
        </>
      )}
    </>
  );
}
