import { useState } from "react";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { AgentBadge, Panel, DashboardTable } from "@/components/dashboard";
import { agents } from "@/lib/dummy";
import { restore } from "@/lib/demo";
import { useDashboard } from "@/hooks/use-dashboard";

export function Exclusions() {
  const { data, save } = useDashboard();
  const [feedback, setFeedback] = useState("");
  function reimport(id: string) {
    const result = restore(data, id);
    if (result.data && !save(result.data, result.message)) return;
    setFeedback(result.message);
  }
  const ids = Object.keys(data.excluded);
  return (
    <Panel
      title="Excluded sessions"
      description="Deleted sessions stay excluded on rescan. Reimport a parent to restore its available descendants."
    >
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          reimport(form.get("agent") + ":" + String(form.get("id")).trim());
        }}
      >
        <label className="field">
          Agent
          <select name="agent">
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field grow">
          External session ID
          <input name="id" placeholder="Session ID" required pattern=".*\S.*" />
        </label>
        <Button type="submit">Reimport session</Button>
      </form>
      {feedback && (
        <p role="status" className="mt-3 text-sm">
          {feedback}
        </p>
      )}
      <div className="mt-5">
        {ids.length ? (
          <DashboardTable
            title="Excluded sessions"
            headers={["Agent", "Session ID", "Excluded by", "Action"]}
          >
            {ids.map((id) => {
              const [agent, externalId] = id.split(":");
              return (
                <TableRow key={id}>
                  <TableCell>
                    <AgentBadge id={agent} />
                  </TableCell>
                  <TableHead scope="row" className="mono">{externalId}</TableHead>
                  <TableCell>
                    {data.excluded[id] === id
                      ? "Individual exclusion"
                      : data.excluded[id].split(":")[1]}
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" onClick={() => reimport(id)}>
                      Reimport
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </DashboardTable>
        ) : (
          <p className="muted">No excluded sessions.</p>
        )}
      </div>
    </Panel>
  );
}
