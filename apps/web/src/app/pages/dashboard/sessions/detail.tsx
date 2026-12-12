import { Link, useLocation, useParams } from "react-router";
import { ArrowLeft, Activity as ActivityIcon } from "lucide-react";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import NotFound from "@/app/not-found";
import {
  AgentBadge,
  Breakdown,
  Cost,
  Empty,
  Facts,
  Panel,
  StatusBadge,
  DashboardTable,
  Tokens,
} from "@/components/dashboard";
import { DeleteSession } from "@/features/sessions/components/delete-session";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import { activityMetrics } from "@/lib/analytics";
import { timestamp } from "@/lib/dates";
import { descendants, projectFor, slice } from "@/lib/filters";
import { count, duration, percentage } from "@/lib/formatters";
import { usageMetrics } from "@/lib/pricing";
import type { Activity, Session } from "@/types/dashboard";

const labels: Record<Activity["type"], string> = {
  created: "Session created",
  "turn-start": "Turn started",
  "turn-end": "Turn ended",
  model: "Model activity",
  switch: "Model switched",
  "tool-call": "Tool called",
  "tool-result": "Tool result",
  usage: "Token usage",
  error: "Tool error",
  compaction: "Context compacted",
  subagent: "Subagent spawned",
};
export default function SessionDetail() {
  const { source, prices, link, params } = useDashboard();
  const { id } = useParams();
  const location = useLocation();
  const session = source.sessions.find((row) => row.id === id);
  if (!session) return <NotFound session />;
  const backParams = new URLSearchParams(location.state?.search);
  const agent = params.get("agent");
  if (agent) backParams.set("agent", agent);
  else backParams.delete("agent");
  const back =
    location.state?.search !== undefined
      ? paths.sessions + (backParams.size ? "?" + backParams : "")
      : link(paths.sessions);
  const project = projectFor(session);
  const parent = source.sessions.find((row) => row.id === session.parentId);
  const children = source.sessions.filter((row) => row.parentId === id);
  const detail = slice(source, [session]);
  const own = activityMetrics(detail, prices);
  const tree = activityMetrics(
    slice(source, [session, ...descendants(source.sessions, session.id)]),
    prices,
  );
  const sessionLink = (row: Session) => (
    <Link state={location.state} className="mono text-link" to={link(paths.session(row.id))}>
      {row.externalId}
    </Link>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to={back} className="breadcrumb-back">
            <ArrowLeft size={16} />
            Back to Sessions
          </Link>
          <h1 className="mono">{session.externalId}</h1>
          <p className="muted">Full session history</p>
        </div>
        <DeleteSession session={session} back={back} />
      </div>
      <div className="two-columns">
        <Panel title="Session information">
          <Facts
            items={[
              ["External ID", session.externalId],
              ["Agent", <AgentBadge key="agent" id={session.agentId} />],
              [
                "Project",
                project ? (
                  <Link
                    className="text-link mono"
                    to={link(paths.sessions, { project: project.directory })}
                  >
                    {project.directory}
                  </Link>
                ) : (
                  "Unknown"
                ),
              ],
              ["Estimated status", <StatusBadge key="status" status={session.status} />],
              ["Started", timestamp(session.startedAt)],
              ["Last activity", timestamp(session.lastActivity)],
              ["Parent session", parent ? sessionLink(parent) : "None"],
            ]}
          />
        </Panel>
        <Panel title="Token and cost breakdown" description="This session’s own usage">
          <Breakdown metrics={own} />
          <Facts
            items={[
              ["Known tokens", count(own.tokens)],
              ["Reasoning (included in output)", count(own.reasoning)],
              [
                "Estimated API cost",
                own.cost === null ? "Price not configured" : <Cost metrics={own} />,
              ],
              ["Pricing coverage", percentage(own.coverage)],
            ]}
          />
          {own.partial && (
            <p className="panel-footnote">Some usage or pricing data is unavailable.</p>
          )}
          {own.reasoningCoverage !== 100 && (
            <p className="panel-footnote">Reasoning counts are incomplete.</p>
          )}
        </Panel>
      </div>
      <Panel title="Activity timeline" description="Full session history · Metadata only">
        <ol className="max-h-[420px] overflow-y-auto">
          {detail.events
            .sort((a, b) => a.at - b.at)
            .map((event, i) => {
              const child = children.find((row) => row.id === event.childId);
              const record = detail.usage.find(
                (row) =>
                  row.at === event.at && event.type === "usage" && row.turnId === event.turnId,
              );
              return (
                <li key={i} className={"event event--" + event.type}>
                  <span className="event-icon">
                    <ActivityIcon size={14} />
                  </span>
                  <div>
                    <strong>{labels[event.type]}</strong>
                    <div className="mono muted">
                      {event.modelId && event.modelId + " · " + (event.effort ?? "Unknown effort")}
                      {event.tool}
                      {child && sessionLink(child)}
                      {record && (
                        <>
                          <Tokens metrics={usageMetrics([record], prices)} /> tokens
                        </>
                      )}
                    </div>
                  </div>
                  <time className="mono muted" dateTime={new Date(event.at).toISOString()}>
                    {timestamp(event.at)}
                  </time>
                </li>
              );
            })}
        </ol>
      </Panel>
      <Panel title="Turn history" table>
        <DashboardTable
          title="Turn history"
          headers={["Turn", "Started", "Model", "Reasoning effort", "#Tokens", "#Duration"]}
        >
          {detail.turns.map((turn, index) => {
            const usage = detail.usage.filter((row) => row.turnId === turn.id);
            return (
              <TableRow key={turn.id}>
                <TableHead scope="row">Turn {index + 1}</TableHead>
                <TableCell>{timestamp(turn.at)}</TableCell>
                <TableCell className="mono">{turn.modelId}</TableCell>
                <TableCell>{turn.effort ?? "Unknown"}</TableCell>
                <TableCell className="numeric">
                  {usage.length ? <Tokens metrics={usageMetrics(usage, prices)} /> : "N/A"}
                </TableCell>
                <TableCell className="numeric">
                  {duration(turn.endedAt === null ? null : (turn.endedAt - turn.at) / 1000)}
                </TableCell>
              </TableRow>
            );
          })}
        </DashboardTable>
      </Panel>
      <div className="two-columns">
        <Panel title="Model history">
          <Facts
            items={detail.events
              .filter((event) => event.type === "model")
              .map((event) => [
                <span key="model" className="mono">
                  {event.modelId}
                </span>,
                <>
                  {event.effort ?? "Unknown effort"}
                  <p className="muted text-xs">{timestamp(event.at)}</p>
                </>,
              ])}
          />
        </Panel>
        <Panel title="Tool usage">
          <Facts
            items={own.tools.map((tool) => {
              const events = detail.events.filter((event) => event.tool === tool.name);
              const results = events.filter((event) => event.type === "tool-result").length;
              const errors = events.filter((event) => event.type === "error").length;
              return [
                <span key="tool" className="mono">
                  {tool.name}
                </span>,
                tool.value + " calls · " + results + " results · " + errors + " errors",
              ];
            })}
          />
        </Panel>
      </div>
      <Panel
        title="Child sessions"
        description="Tree totals include this session and all known descendants once."
      >
        <Facts
          items={[
            [
              "Own usage",
              <>
                <Tokens metrics={own} /> tokens · <Cost metrics={own} />
              </>,
            ],
            [
              "Tree total",
              <>
                <Tokens metrics={tree} /> tokens · <Cost metrics={tree} />
              </>,
            ],
          ]}
        />
        {children.length ? (
          <Facts
            items={children.map((child) => [
              sessionLink(child),
              <StatusBadge key="child-status" status={child.status} />,
            ])}
          />
        ) : (
          <Empty title="No child sessions" hint="This session has no visible children." />
        )}
      </Panel>
    </>
  );
}
