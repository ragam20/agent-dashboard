import { activityTime, timeZone } from "@/lib/formatters";
import { useEffect, useState } from "react";
import { AgentBadge, DashboardTable, Panel } from "@/components/dashboard";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableRow, TableCell } from "@/components/ui/table";
import { AgentSelect } from "@/components/agent-select";
import { useDashboard } from "@/hooks/use-dashboard";
import { useExcludedSessions } from "../hooks/use-excluded-sessions";
import type { Reimport } from "../hooks/use-reimport-session";
export function ExcludedSessionsTable({
  mutation,
  disabled,
}: {
  mutation: Reimport;
  disabled: boolean;
}) {
  const { configuration, refreshing } = useDashboard();
  const [agent, setAgent] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (search === query) return;
    const timer = setTimeout(() => {
      setQuery(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);
  const result = useExcludedSessions(agent, query, page);
  const data = result.data;
  const pages = data?.pagination.totalPages ?? 0;
  if (data && !result.isFetching && page > Math.max(1, pages)) setPage(Math.max(1, pages));
  return (
    <div id="exclusions" className="min-w-0">
      <Panel
        title="Excluded sessions"
        description="Automatic sync skips these sessions across all dates."
        table
      >
        <div className="flex flex-wrap gap-3 pb-4">
          <AgentSelect
            label="Filter excluded sessions by agent"
            sources={configuration.sources}
            all
            value={agent}
            change={(value) => {
              setAgent(value);
              setPage(1);
            }}
          />
          <Input
            className="max-w-sm"
            aria-label="Search excluded sessions"
            placeholder="Search session ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {result.isFetching && !refreshing && <span role="status">Loading exclusions…</span>}
          {result.isError && (
            <div role="alert">
              Could not refresh exclusions.{" "}
              <Button variant="outline" onClick={() => void result.refetch()}>
                Retry
              </Button>
            </div>
          )}
        </div>
        {data &&
          (data.items.length === 0 ? (
            <p className="pb-4 muted">
              {agent || query ? "No matching exclusions" : "No excluded sessions"}
            </p>
          ) : (
            <DashboardTable
              title="Excluded sessions"
              headers={[
                "Agent",
                "Session ID",
                "Exclusion",
                "Parent",
                "Excluded at (" + timeZone + ")",
                "Action",
              ]}
            >
              {data.items.map((row) => {
                const { agentId, externalSessionId, blockingAncestorId, blockedReason } = row;
                const pending =
                  mutation.isPending &&
                  mutation.variables.agentId === agentId &&
                  mutation.variables.externalSessionId === externalSessionId;
                return (
                  <TableRow key={agentId + ":" + externalSessionId}>
                    <TableCell>
                      <AgentBadge id={agentId} />
                    </TableCell>
                    <TableCell className="mono">{externalSessionId}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {row.exclusionType === "direct" ? "Direct" : "Inherited"}
                      </Badge>
                      {row.exclusionType === "inherited" && (
                        <div className="text-xs muted">Root · {row.rootExternalSessionId}</div>
                      )}
                    </TableCell>
                    <TableCell className="mono">{row.parentExternalSessionId ?? "—"}</TableCell>
                    <TableCell className="mono">{activityTime(row.excludedAt)}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={disabled || !row.canReimport}
                        onClick={() => mutation.mutate({ agentId, externalSessionId })}
                      >
                        {pending ? "Reimporting…" : "Reimport"}
                      </Button>
                      {blockingAncestorId && (
                        <div>
                          <button
                            className="text-link"
                            onClick={() => {
                              setAgent(agentId);
                              setSearch(blockingAncestorId);
                              setQuery(blockingAncestorId);
                              setPage(1);
                            }}
                          >
                            Restore parent first · {blockingAncestorId}
                          </button>
                        </div>
                      )}
                      {blockedReason === "SOURCE_DISABLED" && (
                        <div>
                          <a className="text-link" href="#agent-sources">
                            Enable source first
                          </a>
                        </div>
                      )}
                      {blockedReason === "RELATION_CONFLICT" && <div>Relationship unavailable</div>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </DashboardTable>
          ))}
        {pages > 1 && (
          <nav
            aria-label="Excluded session pages"
            className="flex items-center justify-end gap-3 border-t p-4"
          >
            <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            {page} / {pages}
            <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </nav>
        )}
      </Panel>
    </div>
  );
}
