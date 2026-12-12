import { Link, useLocation } from "react-router";
import { ArrowUpDown, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AgentBadge, Cost, Empty, StatusBadge, Tokens } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Filters } from "@/components/filters";
import { Export } from "@/components/export";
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
  const { params, source, scope, prices, update, link } = useDashboard();
  const location = useLocation();
  if (!source.sessions.length) {
    return (
      <section className="panel">
        <Empty
          title="Session data isn’t available yet"
          hint={
            <Link className="text-link" to={link(paths.settings)}>
              Manage imports in Settings
            </Link>
          }
        />
      </section>
    );
  }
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
          <Table
            containerProps={{
              role: "region",
              "aria-label": "Matching sessions",
              tabIndex: 0,
              className: "table-scroll",
            }}
          >
            <TableHeader>
              <TableRow>
                {["Session ID", "Agent", "Project", "Model", "Status"].map((label) => (
                  <TableHead key={label} scope="col">
                    {label}
                  </TableHead>
                ))}
                {Object.entries(sortable).map(([field, label]) => (
                  <TableHead
                    key={field}
                    scope="col"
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
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.slice((page - 1) * size, page * size).map((row) => {
                const { session } = row;
                return (
                  <TableRow key={session.id}>
                    <TableHead scope="row">
                      <Link
                        className="text-link mono"
                        state={{ search: location.search }}
                        to={link(paths.session(session.id))}
                      >
                        {session.externalId}
                      </Link>
                    </TableHead>
                    <TableCell>
                      <AgentBadge id={session.agentId} />
                    </TableCell>
                    <TableCell title={projectFor(session)?.directory}>
                      {projectFor(session)?.name ?? "Unknown"}
                    </TableCell>
                    <TableCell className="mono">
                      {row.models.map((model) => (
                        <div key={model}>{model}</div>
                      ))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={session.status} />
                    </TableCell>
                    <TableCell>{timestamp(row.lastActivity)}</TableCell>
                    <TableCell className="numeric mono">{row.turns}</TableCell>
                    <TableCell className="numeric mono">
                      <Tokens metrics={row} />
                    </TableCell>
                    <TableCell className="numeric mono">
                      <Cost metrics={row} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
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
