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
import { Bars, Empty, Panel, Stat, DashboardTable } from "@/components/dashboard";
import { EstimatedCost, CacheSavings, PricingCoverage, ConfigurePricing } from "@/components/cost";
import { Trend } from "@/components/trend";
import {
  MetricComparison,
  CacheNote,
  type Metric,
} from "@/features/dashboard/components/metric-comparison";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import { averageTokens, count, duration, percentage, tokenCount } from "@/lib/formatters";
import type { AnalyticsData } from "@/types/analytics";

const labels = {
  input: "Regular input",
  output: "Output",
  cacheRead: "Cache read",
  cacheWrite: "Cache write",
};
const colors = {
  input: "token-input",
  output: "token-output",
  cacheRead: "token-read",
  cacheWrite: "token-write",
};
function Breakdown({ token }: { token: AnalyticsData["token"] }) {
  return (
    <Panel
      title="Token breakdown"
      description="Shares of known tokens. Reasoning is included in output."
    >
      <div className="stacked-track" aria-hidden>
        {token.categories.map((c) => (
          <span key={c.key} className={colors[c.key]} style={{ width: (c.share ?? 0) + "%" }} />
        ))}
      </div>
      <ul className="legend-list">
        {token.categories.map((c) => (
          <li key={c.key}>
            <span className={colors[c.key]} />
            <strong>
              {labels[c.key]} {c.partial && <span className="partial">Partial</span>}
            </strong>
            <span className="mono break-all">{tokenCount(c.tokens)}</span>
            <small>{percentage(c.share)}</small>
          </li>
        ))}
      </ul>
      <p className="panel-footnote">
        Total input · {tokenCount(token.totalInput)} {token.cache.partial && "(partial)"} · Reported
        reasoning tokens · {tokenCount(token.tokens.reasoning)}
      </p>
    </Panel>
  );
}
type Model = AnalyticsData["model"]["models"][number];
const modelName = (row: Model) =>
  row.name + " · " + (row.agentId === "codex" ? "Codex" : "Claude Code");
export function AnalyticsGroup({ data, group }: { data: AnalyticsData; group: string }) {
  const { link } = useDashboard();
  const { token, model, cost, activity, comparison, period } = data;
  const delta = (metric: Metric) =>
    comparison && <MetricComparison comparison={comparison} metric={metric} />;
  const modelLink = (row: Model) =>
    link(paths.sessions, { agent: row.agentId, model: row.id ?? "unknown" });
  const partial = <span className="partial">Partial</span>;
  if (group === "activity")
    return (
      <>
        <div className="stat-grid stat-grid--three">
          <Stat
            label="Total turns"
            icon={Activity}
            value={count(activity.turns)}
            note={delta("turns")}
          />
          <Stat
            label="Errors"
            icon={TriangleAlert}
            value={count(activity.errors)}
            note={
              <>
                {activity.errorsPartial && partial}
                {activity.errors === null || activity.errorsPartial
                  ? "Claude Code does not report explicit errors."
                  : "Explicit error events only."}
                {delta("errors")}
              </>
            }
          />
          <Stat
            label="Average turn duration"
            icon={Clock}
            value={duration(activity.averageDuration)}
            note={
              <>
                {count(activity.timedTurns)} turns with known duration{" "}
                {activity.durationPartial && partial}
                {delta("averageDuration")}
              </>
            }
          />
        </div>
        <Panel title="Tool call frequency" description="Grouped by original tool name.">
          {activity.tools.length ? (
            <Bars
              items={activity.tools.map((t) => ({
                id: t.name ?? "unknown",
                name: t.name ?? "Unknown",
                value: t.calls,
                to: link(paths.sessions, { tool: t.name ?? "unknown" }),
              }))}
            />
          ) : (
            <Empty title="No tool calls" />
          )}
        </Panel>
      </>
    );
  if (!token.events)
    return <Empty title="No token usage" hint="Matching activity has no token records." />;
  if (group === "model")
    return (
      <>
        <div className="two-columns">
          <Stat
            label="Reasoning token ratio"
            icon={Layers}
            value={percentage(model.reasoningRatio)}
            note={
              <>
                {model.reasoningPartial && partial} Reasoning as a share of covered output{" "}
                {delta("reasoningRatio")}
              </>
            }
          />
          <Stat
            label="Reasoning coverage"
            icon={Database}
            value={percentage(model.reasoningCoverage)}
            note={
              <>
                {model.outputPartial && partial} Output with known reasoning data{" "}
                {delta("reasoningCoverage")}
              </>
            }
          />
        </div>
        <div className="two-columns">
          <Panel title="Token usage by model">
            <Bars
              items={model.models.map((row) => ({
                id: row.id ?? row.agentId,
                name: modelName(row),
                value: row.tokens.total,
                partial: row.tokens.partial,
                to: modelLink(row),
              }))}
            />
          </Panel>
          <Panel title="Token usage by reasoning effort">
            <Bars
              items={model.efforts.map((row) => ({
                id: row.id ?? "unknown",
                name: row.name,
                value: row.tokens.total,
                partial: row.tokens.partial,
                to: link(paths.sessions, { effort: row.id ?? "unknown" }),
              }))}
            />
          </Panel>
        </div>
      </>
    );
  if (group === "cost")
    return (
      <>
        <div className="stat-grid stat-grid--three">
          <Stat
            label="Estimated API cost"
            icon={Coins}
            value={<EstimatedCost cost={cost.summary} />}
            note={
              <>
                <ConfigurePricing cost={cost.summary} />
                {delta("estimatedCost")}
              </>
            }
          />
          <Stat
            label="Net cache savings"
            icon={PiggyBank}
            value={<CacheSavings cost={cost.summary} />}
            note={delta("cacheSavings")}
          />
          <Stat
            label="Pricing coverage"
            icon={Layers}
            value={<PricingCoverage cost={cost.summary} />}
            note={
              <>
                {cost.summary.usagePartial
                  ? "Incomplete usage"
                  : "Share of known tokens with applicable rates"}
                {delta("pricingCoverage")}
              </>
            }
          />
        </div>
        <Panel title="Estimated cost trend">
          {cost.summary.estimatedCost === null && cost.summary.missingPricing ? (
            <Empty title="Price not configured" hint={<ConfigurePricing cost={cost.summary} />} />
          ) : (
            <Trend period={period} trend={cost.trend} cost />
          )}
        </Panel>
        <Panel title="Estimated cost by model" table>
          <DashboardTable
            title="Cost by model"
            headers={["Model", "#Tokens", "#Estimated cost", "#Cache savings", "#Pricing coverage"]}
          >
            {model.models.map((row) => (
              <TableRow key={row.id ?? row.agentId}>
                <TableHead scope="row">
                  <Link className="text-link mono" to={modelLink(row)}>
                    {modelName(row)}
                  </Link>
                </TableHead>
                <TableCell className="numeric mono">
                  {tokenCount(row.tokens.total)} {row.tokens.partial && partial}
                </TableCell>
                <TableCell className="numeric mono">
                  <EstimatedCost cost={row.cost} unknown={!row.id} />
                </TableCell>
                <TableCell className="numeric mono">
                  <CacheSavings cost={row.cost} />
                </TableCell>
                <TableCell className="numeric mono">
                  <PricingCoverage cost={row.cost} />
                </TableCell>
              </TableRow>
            ))}
          </DashboardTable>
        </Panel>
      </>
    );
  return (
    <>
      <div className="stat-grid stat-grid--overview">
        <Stat
          label="Total tokens"
          icon={Layers}
          value={<span className="break-all">{tokenCount(token.tokens.total)}</span>}
          note={
            <>
              {token.tokens.partial && partial}
              {delta("tokens")}
            </>
          }
        />
        <Stat
          label="Average tokens per turn"
          icon={ArrowLeftRight}
          value={<span className="break-all">{averageTokens(token.average)}</span>}
          note={
            <>
              {token.averagePartial && partial}
              {count(token.attributedTurns)} attributed turns · {count(token.unattributedEvents)}{" "}
              events without a turn {delta("average")}
            </>
          }
        />
        <Stat
          label="Cache hit ratio"
          icon={Database}
          value={percentage(token.cache.hitRatio)}
          note={
            <>
              <CacheNote cache={token.cache} />
              {delta("cacheHitRatio")}
            </>
          }
        />
        <Stat
          label="Cache write ratio"
          icon={Layers}
          value={percentage(token.cache.writeRatio)}
          note={
            <>
              <CacheNote cache={token.cache} />
              {delta("cacheWriteRatio")}
            </>
          }
        />
      </div>
      <Panel title="Token usage trend">
        <Trend period={period} trend={token.trend} />
      </Panel>
      <Breakdown token={token} />
    </>
  );
}
