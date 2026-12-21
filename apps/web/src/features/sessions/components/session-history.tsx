import { isAxiosError } from "axios";
import { Link, useLocation } from "react-router";
import {
  AlertTriangle,
  ArrowRightLeft,
  Bot,
  CheckCircle,
  CirclePlay,
  CircleStop,
  Coins,
  Cpu,
  FileStack,
  GitBranch,
  MessageSquare,
  Terminal,
  Wrench,
  XCircle,
} from "lucide-react";
import { DashboardTable, Empty, Panel } from "@/components/dashboard";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { QueryState } from "@/features/dashboard/components/query-state";
import type { SessionDetail, SessionList, TimelineItem } from "@/types/session";
import { activityTime, timeZone } from "@/lib/formatters";
import { useSessionTimeline } from "../hooks/use-session-timeline";
import { useSessionTurns } from "../hooks/use-session-turns";
import { TokenDetails, Reference, Total } from "./session-summary";

const tabs = { activity: "Activity", turns: "Turns", models: "Models", tools: "Tools" };
type Tab = keyof typeof tabs;
function useHistoryNavigation() {
  const { search, state } = useLocation();
  const params = new URLSearchParams(search);
  const value = params.get("tab") ?? "activity";
  const tab = Object.hasOwn(tabs, value) ? (value as Tab) : "activity";
  const page = Number(params.get(tab + "Page"));
  function destination(changes: Record<string, string | null>) {
    const next = new URLSearchParams(search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    return {
      to: "?" + next,
      state,
      onClick: () => document.getElementById("session-history")?.scrollIntoView({ block: "start" }),
    };
  }
  return {
    tab,
    turnId: tab === "activity" ? params.get("turnId") : null,
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    select: (tab: string) => destination({ tab }),
    activity: (turnId: string | null) =>
      destination({ tab: "activity", turnId, activityPage: null }),
    changePage: (n: number) => destination({ [tab + "Page"]: String(n) }),
  };
}

function Pages({ pagination: { page, totalPages } }: { pagination: SessionList["pagination"] }) {
  const { changePage } = useHistoryNavigation();
  if (totalPages <= 1 && page === 1) return null;
  return (
    <nav
      aria-label="History pages"
      className="flex flex-wrap justify-end gap-4 items-center border-t p-4"
    >
      {page > 1 && (
        <Link className="text-link" {...changePage(page > totalPages ? 1 : page - 1)}>
          {page > totalPages ? "First page" : "Previous"}
        </Link>
      )}
      <span className="mono text-xs">
        {page} / {totalPages}
      </span>
      {page < totalPages && (
        <Link className="text-link" {...changePage(page + 1)}>
          Next
        </Link>
      )}
    </nav>
  );
}

const events = {
  session_started: ["Session started", MessageSquare],
  turn_started: ["Turn started", CirclePlay],
  turn_completed: ["Turn completed", CheckCircle],
  turn_cancelled: ["Turn cancelled", CircleStop],
  turn_failed: ["Turn failed", XCircle],
  model_activity: ["Model activity", Cpu],
  model_changed: ["Model changed", ArrowRightLeft],
  tool_called: ["Tool called", Wrench],
  tool_result: ["Tool result", Terminal],
  token_usage: ["Token usage", Coins],
  context_compacted: ["Context compacted", FileStack],
  subagent_started: ["Subagent started", GitBranch],
  subagent_finished: ["Subagent finished", Bot],
  error: ["Error", AlertTriangle],
} as const;

function EventRow({ item, models }: { item: TimelineItem; models: boolean }) {
  const [label, Icon] = events[item.type];
  const { activity } = useHistoryNavigation();
  const badge = item.status ?? (item.type === "tool_result" ? "unknown" : null);
  return (
    <li className={"event event--" + item.type.split("_")[0]}>
      <span className="event-icon">
        <Icon size={15} />
      </span>
      <div className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-2">
          <strong>{label}</strong>
          {item.toolName && <span className="mono">{item.toolName}</span>}
          {badge && (
            <span className="rounded-md border px-2 py-0.5 text-xs capitalize">{badge}</span>
          )}
          {item.tokens && (
            <span>
              <Total tokens={item.tokens} /> tokens
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted">
          {(models || item.model) && <span>Model · {item.model ?? "Unknown"}</span>}
          {(models || item.reasoningEffort) && (
            <span>Effort · {item.reasoningEffort ?? "Unknown"}</span>
          )}
          {item.turnId ? (
            <Link className="text-link mono break-all" {...activity(item.turnId)}>
              Turn {item.externalTurnId ?? item.turnId}
            </Link>
          ) : (
            models && <span>Turn · Unknown</span>
          )}
        </div>
        {item.tokens && (
          <details>
            <summary className="text-link text-xs">Token breakdown</summary>
            <TokenDetails tokens={item.tokens} />
          </details>
        )}
        {item.relatedSession && <Reference session={item.relatedSession} />}
      </div>
      <time className="muted mono">
        {item.occurredAt === null ? "Unknown time" : activityTime(item.occurredAt)}
      </time>
    </li>
  );
}

function Timeline({ id, view }: { id: string; view: "activity" | "models" }) {
  const { turnId, page, activity } = useHistoryNavigation();
  const query = useSessionTimeline(id, view, turnId, page);
  const { data, error } = query;
  const unavailable =
    turnId && !data && isAxiosError(error) && [400, 404].includes(error.response?.status ?? 0);
  return (
    <Panel
      title={tabs[view]}
      description={turnId ? "Filtered by turn " + turnId : "Newest first"}
      action={
        turnId && (
          <Link className="text-link" {...activity(null)}>
            Show all activity
          </Link>
        )
      }
    >
      {unavailable ? (
        <Empty title="Turn unavailable" hint="This turn is not available in this session." />
      ) : (
        <QueryState query={query} mode="history" />
      )}
      {data && (
        <>
          {data.items.length ? (
            <ol>
              {data.items.map((item) => (
                <EventRow key={item.type + item.id} item={item} models={view === "models"} />
              ))}
            </ol>
          ) : (
            <Empty
              title={view === "models" ? "No model history" : "No activity"}
              hint="No records are available for this view."
            />
          )}
          <Pages pagination={data.pagination} />
        </>
      )}
    </Panel>
  );
}

function Turns({ id }: { id: string }) {
  const { page, activity } = useHistoryNavigation();
  const query = useSessionTurns(id, page);
  const { data } = query;
  return (
    <Panel table title="Turns">
      <QueryState mode="history" query={query} />
      {data && (
        <>
          {data.items.length ? (
            <DashboardTable
              title="Turns"
              headers={[
                "Turn ID",
                "Started (" + timeZone + ")",
                "Ended (" + timeZone + ")",
                "#Duration",
                "Outcome",
                "Models",
                "Reasoning effort",
                "#Tool calls",
                "#Tokens",
                "Activity",
              ]}
            >
              {data.items.map((turn) => (
                <TableRow key={turn.id}>
                  <TableHead scope="row" className="mono">
                    {turn.externalId ?? turn.id}
                  </TableHead>
                  <TableCell className="mono">{activityTime(turn.startedAt)}</TableCell>
                  <TableCell className="mono">{activityTime(turn.endedAt)}</TableCell>
                  <TableCell className="numeric mono">
                    {turn.durationMs === null ? "N/A" : turn.durationMs.toLocaleString() + " ms"}
                  </TableCell>
                  <TableCell className="capitalize">{turn.outcome ?? "Unknown"}</TableCell>
                  <TableCell>{turn.models.join(", ") || "Unknown"}</TableCell>
                  <TableCell>{turn.reasoningEfforts.join(", ") || "Unknown"}</TableCell>
                  <TableCell className="numeric mono">{turn.toolCalls}</TableCell>
                  <TableCell className="numeric">
                    <Total tokens={turn.tokens} />
                  </TableCell>
                  <TableCell>
                    <Link className="text-link" {...activity(turn.id)}>
                      View activity
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </DashboardTable>
          ) : (
            <Empty title="No turns" hint="No turns were recorded for this session." />
          )}
          <Pages pagination={data.pagination} />
        </>
      )}
    </Panel>
  );
}

function Tools({ tools }: { tools: SessionDetail["tools"] }) {
  return (
    <Panel title="Tools" table>
      {tools.length ? (
        <DashboardTable
          title="Tool outcomes"
          headers={["Tool", "#Calls", "#Success", "#Failure", "#Cancelled", "#Unknown"]}
        >
          {tools.map((row) => (
            <TableRow key={JSON.stringify(row.name)}>
              <TableHead scope="row">{row.name ?? "Unknown"}</TableHead>
              {(["calls", "success", "failure", "cancelled", "unknown"] as const).map((key) => (
                <TableCell className="mono numeric" key={key}>
                  {row[key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </DashboardTable>
      ) : (
        <Empty title="No tool calls" hint="This session has no recorded tool calls." />
      )}
    </Panel>
  );
}

export function SessionHistory({ session }: { session: SessionDetail }) {
  const { tab, select } = useHistoryNavigation();
  return (
    <>
      <nav id="session-history" className="section-tabs scroll-mt-20" aria-label="Session history">
        {Object.entries(tabs).map(([key, title]) => (
          <Link key={key} {...select(key)} aria-current={tab === key ? "page" : undefined}>
            {title}
          </Link>
        ))}
      </nav>
      {tab === "tools" ? (
        <Tools tools={session.tools} />
      ) : tab === "turns" ? (
        <Turns id={session.id} />
      ) : (
        <Timeline id={session.id} view={tab} />
      )}
    </>
  );
}
