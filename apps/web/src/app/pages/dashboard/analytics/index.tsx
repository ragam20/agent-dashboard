import { Link } from "react-router";
import {
  Activity,
  ArrowLeftRight,
  Clock,
  Coins,
  Database,
  Layers,
  PiggyBank,
  TriangleAlert,
} from "lucide-react";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { Bars, Breakdown, Cost, Empty, Panel, Stat, DashboardTable } from "@/components/dashboard";
import { Trend } from "@/components/trend";
import { Filters } from "@/components/filters";
import { Export } from "@/components/export";
import { paths } from "@/config/paths";
import { useLegacyDashboard } from "@/hooks/use-dashboard";
import { activityMetrics, usageBy } from "@/lib/analytics";
import { count, duration, percentage } from "@/lib/formatters";

const groups = { token: "Token", model: "Model", cost: "Cost", activity: "Activity" };
export default function Analytics() {
  const { scope, params, prices, link } = useLegacyDashboard();
  const tab = params.get("group") ?? "token";
  const group = Object.hasOwn(groups, tab) ? tab : "token";
  const totals = activityMetrics(scope, prices);
  const byModel = usageBy(scope.usage, "modelId", prices);
  const toSessions = (key: string, name: string) =>
    link(paths.sessions, { [key]: name === "Unknown" ? "unknown" : name });
  const rankings = (key: "modelId" | "effort") =>
    usageBy(scope.usage, key, prices).map((row) => ({
      name: row.name,
      value: row.tokens,
      to: toSessions(key === "modelId" ? "model" : "effort", row.name),
    }));
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="section-tabs" aria-label="Analytics groups">
          {Object.entries(groups).map(([key, title]) => {
            const next = new URLSearchParams(params);
            next.set("group", key);
            return (
              <Link key={key} aria-current={key === group ? "page" : undefined} to={"?" + next}>
                {title}
              </Link>
            );
          })}
        </nav>
        <Export key={group} initial={group === "activity" || group === "cost" ? group : "token"} />
      </div>
      <Filters />
      {!scope.sessions.length ? (
        <Empty />
      ) : (
        <>
          {group === "token" && (
            <>
              <div className="stat-grid stat-grid--three">
                <Stat
                  label="Average tokens per turn"
                  icon={ArrowLeftRight}
                  value={count(totals.average)}
                />
                <Stat label="Cache hit ratio" icon={Database} value={percentage(totals.cacheHit)} />
                <Stat
                  label="Cache write ratio"
                  icon={Layers}
                  value={percentage(totals.cacheWrite)}
                />
              </div>
              <Panel title="Token usage trend">
                <Trend />
              </Panel>
              <Panel title="Token breakdown">
                <Breakdown metrics={totals} />
              </Panel>
            </>
          )}
          {group === "model" && (
            <>
              <Stat
                label="Reasoning token ratio"
                icon={Layers}
                value={percentage(totals.reasoningRatio)}
                note={percentage(totals.reasoningCoverage) + " of output has known reasoning data"}
              />
              <div className="two-columns">
                <Panel title="Token usage by model">
                  <Bars items={rankings("modelId")} />
                </Panel>
                <Panel title="Token usage by reasoning effort">
                  <Bars items={rankings("effort")} />
                </Panel>
              </div>
            </>
          )}
          {group === "cost" && (
            <>
              <div className="stat-grid stat-grid--three">
                <Stat label="Estimated API cost" icon={Coins} value={<Cost metrics={totals} />} />
                <Stat
                  label="Net cache savings"
                  icon={PiggyBank}
                  value={<Cost metrics={totals} savings />}
                />
                <Stat
                  label="Pricing coverage"
                  icon={Layers}
                  value={percentage(totals.coverage)}
                  note={
                    totals.unknown.size
                      ? "Some usage quantities are unknown"
                      : "Share of known tokens with applicable rates"
                  }
                />
              </div>
              <Panel title="Estimated cost trend">
                <Trend cost />
              </Panel>
              <Panel title="Estimated cost by model" table>
                <DashboardTable
                  title="Cost by model"
                  headers={["Model", "#Estimated cost", "#Pricing coverage"]}
                >
                  {byModel.map((row) => (
                    <TableRow key={row.name}>
                      <TableHead scope="row">
                        <Link className="text-link mono" to={toSessions("model", row.name)}>
                          {row.name}
                        </Link>
                      </TableHead>
                      <TableCell className="numeric mono">
                        <Cost metrics={row} />
                      </TableCell>
                      <TableCell className="numeric mono">{percentage(row.coverage)}</TableCell>
                    </TableRow>
                  ))}
                </DashboardTable>
              </Panel>
            </>
          )}
          {group === "activity" && (
            <>
              <div className="stat-grid stat-grid--three">
                <Stat label="Total turns" icon={Activity} value={totals.turns} />
                <Stat label="Errors" icon={TriangleAlert} value={totals.errors} />
                <Stat
                  label="Average turn duration"
                  icon={Clock}
                  value={duration(totals.duration)}
                  note="Turns with known duration"
                />
              </div>
              <Panel title="Tool call frequency" description="Grouped by original tool name.">
                <Bars
                  items={totals.tools.map((tool) => ({
                    ...tool,
                    to: toSessions("tool", tool.name),
                  }))}
                />
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}
