import { Link } from "react-router";
import { Folder } from "lucide-react";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { AgentBadge, DashboardTable } from "@/components/dashboard";
import { EstimatedCost, PricingCoverage } from "@/components/cost";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { activityTime, count, timeZone, tokenCount } from "@/lib/formatters";
import type { ProjectItem } from "@/types/project";

export function ProjectsTable({ items }: { items: ProjectItem[] }) {
  const { link } = useDashboard();
  return (
    <div className="project-rows">
      <DashboardTable
        title="Projects"
        headers={[
          "Project",
          "Agents",
          "#Sessions",
          "#Tokens",
          "#Estimated cost",
          "Last activity (" + timeZone + ")",
        ]}
      >
        {items.map((row) => (
          <TableRow key={row.id ?? "unknown"}>
            <TableHead scope="row">
              <div className="identity">
                <span className="identity-icon">
                  <Folder size={16} />
                </span>
                <div className="min-w-0 max-w-xs whitespace-normal wrap-anywhere">
                  <Link
                    className="text-link"
                    to={link(paths.sessions, { project: row.id ?? "unknown" })}
                  >
                    {row.name}
                  </Link>
                  <div className="project-mobile">
                    {row.agents.map((id) => (
                      <AgentBadge key={id} id={id} />
                    ))}
                    <span>{count(row.sessions)} sessions</span>
                  </div>
                  <details className="muted font-normal">
                    <summary>Directory</summary>
                    <div className="mono">{row.directory ?? "Working directory unavailable"}</div>
                    <span className="project-mobile mono">
                      Last activity {activityTime(row.lastActivityAt)} ({timeZone})
                    </span>
                  </details>
                </div>
              </div>
            </TableHead>
            <TableCell>
              <div className="grid justify-items-start gap-1">
                {row.agents.map((id) => (
                  <AgentBadge key={id} id={id} />
                ))}
              </div>
            </TableCell>
            <TableCell className="numeric mono">{count(row.sessions)}</TableCell>
            <TableCell className="numeric mono">
              {row.hasUsage ? tokenCount(row.tokens) : "No usage"}{" "}
              {row.partial && <span className="partial">Partial</span>}
            </TableCell>
            <TableCell className="numeric mono">
              <EstimatedCost cost={row.cost} />
              {row.hasUsage && (
                <div className="text-xs muted">
                  <PricingCoverage cost={row.cost} />
                </div>
              )}
            </TableCell>
            <TableCell className="mono">{activityTime(row.lastActivityAt)}</TableCell>
          </TableRow>
        ))}
      </DashboardTable>
    </div>
  );
}
