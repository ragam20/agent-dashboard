import { Link, useLocation } from "react-router";
import { ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AgentBadge, Cost, Empty, StatusBadge, Tokens } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Filters } from "@/components/filters";
import { Export } from "@/components/export";
import { DeleteSession } from "@/features/sessions/components/delete-session";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { slice, projectFor } from "@/lib/filters";
import { activityMetrics } from "@/lib/analytics";
import { timestamp } from "@/lib/dates";

const sortable = {
  lastActivity: "Last activity",
  turns: "Turns",
  tokens: "Tokens",
  cost: "Estimated cost",
};
const size = 10;

export default function Sessions() {
  const { params, scope, prices, update, link } = useDashboard();
  const location = useLocation();
  const key = params.get("sort") ?? "lastActivity";
  const sort = (Object.hasOwn(sortable, key) ? key : "lastActivity") as keyof typeof sortable;
  const ascending = params.get("order") === "asc";
  const rows = scope.sessions
    .map((session) => {
      const details = slice(scope, [session]);
      return {
        session,
        models: [
          ...new Set([...details.turns, ...details.usage].map((row) => row.modelId ?? "Unknown")),
        ],
        ...activityMetrics(details, prices),
      };
    })
    .sort((a, b) => {
      const left = a[sort],
        right = b[sort];
      if (left === null) return right === null ? 0 : 1;
      if (right === null) return -1;
      return (Number(left) - Number(right)) * (ascending ? 1 : -1);
    });
  const pages = Math.ceil(rows.length / size);
  const page = Math.max(1, Math.min(pages, parseInt(params.get("page") ?? "1") || 1));
  return (
    <section className="panel panel--table">
      <div className="grid gap-4 p-4 md:p-6">
        <Filters search />
        <div className="flex items-center justify-between">
          <p role="status" className="text-sm muted">
            {rows.length} matching sessions
          </p>
          <Export />
        </div>
      </div>
      {rows.length ? (
        <>
          <div role="region" aria-label="Matching sessions" className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {["Session ID", "Agent", "Project", "Model", "Status"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                  {Object.entries(sortable).map(([field, label]) => (
                    <th
                      key={field}
                      className={field === "lastActivity" ? "" : "numeric"}
                      aria-sort={field !== sort ? "none" : ascending ? "ascending" : "descending"}
                    >
                      <button
                        className="inline-flex items-center gap-1"
                        onClick={() =>
                          update({
                            sort: field,
                            order: field === sort && !ascending ? "asc" : "desc",
                          })
                        }
                      >
                        {label}
                        <ArrowUpDown size={13} />
                      </button>
                    </th>
                  ))}
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.slice((page - 1) * size, page * size).map((row) => {
                  const { session } = row;
                  return (
                    <tr key={session.id}>
                      <th scope="row">
                        <Link
                          className="text-link mono"
                          state={{ search: location.search }}
                          to={link(paths.session(session.id))}
                        >
                          {session.externalId}
                        </Link>
                      </th>
                      <td>
                        <AgentBadge id={session.agentId} />
                      </td>
                      <td title={projectFor(session)?.directory}>
                        {projectFor(session)?.name ?? "Unknown"}
                      </td>
                      <td className="mono">
                        {row.models.map((model) => (
                          <div key={model}>{model}</div>
                        ))}
                      </td>
                      <td>
                        <StatusBadge status={session.status} />
                      </td>
                      <td>{timestamp(row.lastActivity)}</td>
                      <td className="numeric mono">{row.turns}</td>
                      <td className="numeric mono">
                        <Tokens metrics={row} />
                      </td>
                      <td className="numeric mono">
                        <Cost metrics={row} />
                      </td>
                      <td>
                        <DeleteSession session={session} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <nav
              className="flex items-center justify-end gap-3 border-t p-4"
              aria-label="Session pages"
            >
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => update({ page: String(page - 1) })}
              >
                <ChevronLeft />
                Previous
              </Button>
              <span>
                {page} / {pages}
              </span>
              <Button
                variant="outline"
                disabled={page === pages}
                onClick={() => update({ page: String(page + 1) })}
              >
                Next
                <ChevronRight />
              </Button>
            </nav>
          )}
        </>
      ) : (
        <Empty title="No matching sessions" hint="Change your search or clear the filters." />
      )}
    </section>
  );
}
