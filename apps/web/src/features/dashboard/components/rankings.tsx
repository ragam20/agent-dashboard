import { Bars, Panel } from "@/components/dashboard";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import type { OverviewData } from "@/types/overview";
export function Rankings({
  topModels,
  topProjects,
}: Pick<OverviewData, "topModels" | "topProjects">) {
  const { link } = useDashboard();
  return (
    <div className="two-columns">
      <Panel title="Top models" description="Ranked by total tokens.">
        <Bars
          items={topModels.map((row) => ({
            ...row,
            name: row.agentId
              ? row.name + " · " + (row.agentId === "codex" ? "Codex" : "Claude Code")
              : row.name,
            value: row.tokens,
            to: link(paths.sessions, { model: row.id }),
          }))}
        />
      </Panel>
      <Panel title="Top projects" description="Ranked by total tokens.">
        <Bars
          items={topProjects.map((row) => ({
            ...row,
            name:
              topProjects.filter((p) => p.name === row.name).length > 1
                ? (row.directory ?? row.name)
                : row.name,
            value: row.tokens,
            to: link(paths.sessions, { project: row.id }),
          }))}
        />
      </Panel>
    </div>
  );
}
