import { Link } from "react-router";
import { Folder } from "lucide-react";
import { Panel, AgentBadge, Empty, Table, Cost, Tokens } from "@/components/dashboard";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { timestamp } from "@/lib/dates";
import { projectRows } from "@/lib/analytics";

export default function Projects() {
  const { scope, prices, link } = useDashboard();
  const rows = projectRows(scope, prices);
  return (
    <Panel title="Project usage" description="Grouped by working directory." table>
      {rows.length ? (
        <Table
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
            <tr key={row.directory}>
              <th scope="row">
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
              </th>
              <td>
                <div className="grid gap-1">
                  {row.agents.map((id) => (
                    <AgentBadge key={id} id={id} />
                  ))}
                </div>
              </td>
              <td className="numeric mono">{row.sessions}</td>
              <td className="numeric mono">
                <Tokens metrics={row} />
              </td>
              <td className="numeric mono">
                <Cost metrics={row} />
              </td>
              <td>{timestamp(row.lastActivity)}</td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty />
      )}
    </Panel>
  );
}
