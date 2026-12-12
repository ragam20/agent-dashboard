import { Link } from "react-router";
import { Folder } from "lucide-react";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { Panel, AgentBadge, Empty, DashboardTable, Cost, Tokens } from "@/components/dashboard";
import { useLegacyDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { timestamp } from "@/lib/dates";
import { projectRows } from "@/lib/analytics";

export default function Projects() {
  const { scope, prices, link } = useLegacyDashboard();
  const rows = projectRows(scope, prices);
  return (
    <Panel title="Project usage" description="Grouped by working directory." table>
      {rows.length ? (
        <DashboardTable
          title="Projects"
          headers={[
            "Project",
            "Agents",
            "#Sessions",
            "#Tokens",
            "#Estimated cost",
            "Last activity",
          ]}
        >
          {rows.map((row) => (
            <TableRow key={row.directory}>
              <TableHead scope="row">
                <div className="identity">
                  <span className="identity-icon">
                    <Folder size={16} />
                  </span>
                  <div>
                    <Link
                      className="text-link"
                      to={link(paths.sessions, {
                        project: row.directory === "Unknown" ? "unknown" : row.directory,
                      })}
                    >
                      {row.name}
                    </Link>
                    <div className="mono muted">{row.directory}</div>
                  </div>
                </div>
              </TableHead>
              <TableCell>
                <div className="grid gap-1">
                  {row.agents.map((id) => (
                    <AgentBadge key={id} id={id} />
                  ))}
                </div>
              </TableCell>
              <TableCell className="numeric mono">{row.sessions}</TableCell>
              <TableCell className="numeric mono">
                <Tokens metrics={row} />
              </TableCell>
              <TableCell className="numeric mono">
                <Cost metrics={row} />
              </TableCell>
              <TableCell>{timestamp(row.lastActivity)}</TableCell>
            </TableRow>
          ))}
        </DashboardTable>
      ) : (
        <Empty />
      )}
    </Panel>
  );
}
