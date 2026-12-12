import { Link, useLocation } from "react-router";
import { ChevronRight, MessagesSquare } from "lucide-react";
import { Empty, More, Panel, StatusBadge } from "@/components/dashboard";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { activityTime } from "@/lib/formatters";
import type { OverviewData } from "@/types/overview";

export function RunningSessions({ running }: { running: OverviewData["running"] }) {
  const { configuration, params, link } = useDashboard();
  const { search } = useLocation();
  const query = new URLSearchParams({ range: "all", status: "Running" });
  if (params.has("agent")) query.set("agent", params.get("agent")!);
  return (
    <Panel
      title="Running sessions"
      description="Only the agent profile applies. All dates are included."
      action={<More to={paths.sessions + "?" + query}>View sessions</More>}
    >
      {running.length ? (
        <ul className="running-list">
          {running.map((row) => (
            <li key={row.id}>
              <Link
                className="running-link"
                to={link(paths.session(row.id))}
                state={{ from: paths.overview, search }}
              >
                <span className={"running-icon " + row.agentId}>
                  <MessagesSquare size={16} />
                </span>
                <span className="running-meta">
                  <strong className="mono" title={row.externalId}>
                    {row.externalId}
                  </strong>
                  <small>
                    {configuration.sources.find((agent) => agent.agentId === row.agentId)?.name} ·{" "}
                    {row.project?.name ?? "Unknown"}
                  </small>
                </span>
                <StatusBadge status={row.status} />
                <ChevronRight size={14} />
              </Link>
              <span className="running-time">Last activity {activityTime(row.lastActivityAt)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No running sessions" hint="No current activity for this profile." />
      )}
    </Panel>
  );
}
