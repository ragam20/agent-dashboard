import { Link } from "react-router";
import {
  Activity,
  ArrowLeftRight,
  ChevronRight,
  Coins,
  Database,
  Layers,
  MessagesSquare,
  PiggyBank,
  SquareTerminal,
  Wrench,
} from "lucide-react";
import { Bars, Cost, Empty, More, Panel, Stat, StatusBadge, Tokens } from "@/components/dashboard";
import { Trend } from "@/components/trend";
import { useDashboard } from "@/hooks/use-dashboard";
import { activityMetrics, projectRows, usageBy } from "@/lib/analytics";
import { filtered, projectFor } from "@/lib/filters";
import { previous, timestamp } from "@/lib/dates";
import { count, percentage } from "@/lib/formatters";
import { agents } from "@/lib/dummy";
import { paths } from "@/config/paths";

export default function Overview() {
  const { source, scope, global, period, prices, link } = useDashboard();
  const totals = activityMetrics(scope, prices);
  const prior = period ? activityMetrics(filtered(source, global, previous(period)), prices) : null;
  const running = source.sessions.filter(
    (row) =>
      row.status === "Running" && (!global.has("agent") || row.agentId === global.get("agent")),
  );
  function delta(key: "tokens" | "cost" | "sessions" | "turns" | "calls" | "cacheHit" | "savings") {
    if (!prior) return "No prior period";
    const current = totals[key],
      baseline = prior[key];
    const incomplete =
      (key === "cost" && (totals.partial || prior.partial)) ||
      (key === "savings" && (totals.savingsPartial || prior.savingsPartial)) ||
      (key === "tokens" && (totals.unknown.size || prior.unknown.size));
    if (incomplete || current === null || !Number(baseline)) return "N/A vs prior period";
    const change = ((Number(current) - Number(baseline)) * 100) / Number(baseline);
    return (
      <>
        <strong>
          {change > 0 ? "+" : ""}
          {percentage(change)}
        </strong>{" "}
        vs prior period
      </>
    );
  }
  const modelItems = usageBy(scope.usage, "modelId", prices).map((row) => ({
    name: row.name,
    value: row.tokens,
    to: link(paths.sessions, { model: row.name === "Unknown" ? "unknown" : row.name }),
  }));
  const projectItems = projectRows(scope, prices).map((row) => ({
    name: row.directory,
    value: row.tokens,
    to: link(paths.sessions, { project: row.directory === "Unknown" ? "unknown" : row.directory }),
  }));
  return (
    <>
      {!source.sessions.length && (
        <Panel
          title="No imported sessions"
          action={<More to={link(paths.settings)}>Manage sources</More>}
        >
          Enable a sample source and rescan, or reimport excluded sessions in Settings.
        </Panel>
      )}
      <div className="stat-grid">
        <Stat
          label="Total tokens"
          value={<Tokens metrics={totals} />}
          icon={Layers}
          note={delta("tokens")}
        />
        <Stat
          label="Estimated cost"
          value={<Cost metrics={totals} />}
          icon={Coins}
          note={delta("cost")}
        />
        <Stat
          label="Total sessions"
          value={count(totals.sessions)}
          icon={SquareTerminal}
          note={delta("sessions")}
        />
        <Stat
          label="Total turns"
          value={count(totals.turns)}
          icon={ArrowLeftRight}
          note={delta("turns")}
        />
        <Stat label="Tool calls" value={count(totals.calls)} icon={Wrench} note={delta("calls")} />
        <Stat
          label="Cache hit ratio"
          value={percentage(totals.cacheHit)}
          icon={Database}
          note={delta("cacheHit")}
        />
        <Stat
          label="Cache savings"
          value={<Cost metrics={totals} savings />}
          icon={PiggyBank}
          note={delta("savings")}
        />
        <Stat
          label="Running sessions"
          value={running.length}
          icon={Activity}
          note="Current demo estimate"
        />
      </div>
      <div className="overview-grid">
        <Panel
          title="Token usage"
          description="Input, output, and cache tokens over time."
          action={<More to={link(paths.analytics)}>View analytics</More>}
        >
          <Trend />
        </Panel>
        <Panel
          title="Running sessions"
          description="Current estimates across all dates."
          action={
            <More to={link(paths.sessions, { status: "Running", range: "all" })}>
              View sessions
            </More>
          }
        >
          {running.length ? (
            <ul className="running-list">
              {running.map((row) => (
                <li key={row.id}>
                  <Link className="running-link" to={link(paths.session(row.id))}>
                    <span className={"running-icon " + row.agentId}>
                      <MessagesSquare size={16} />
                    </span>
                    <span className="running-meta">
                      <strong className="mono">{row.externalId}</strong>
                      <small>
                        {agents.find((agent) => agent.id === row.agentId)?.name} ·{" "}
                        {projectFor(row)?.name ?? "Unknown"}
                      </small>
                    </span>
                    <StatusBadge status={row.status} />
                    <ChevronRight size={14} />
                  </Link>
                  <span className="running-time">Last activity {timestamp(row.lastActivity)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No running sessions" hint="No current activity for this profile." />
          )}
        </Panel>
      </div>
      <div className="two-columns">
        <Panel
          title="Top models"
          description="Ranked by total tokens."
          action={<More to={link(paths.models)}>View models</More>}
        >
          <Bars items={modelItems} />
        </Panel>
        <Panel
          title="Top projects"
          description="Ranked by total tokens."
          action={<More to={link(paths.projects)}>View projects</More>}
        >
          <Bars items={projectItems} />
        </Panel>
      </div>
    </>
  );
}
