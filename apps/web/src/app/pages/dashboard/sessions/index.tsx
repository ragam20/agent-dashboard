import { DeleteSessionDialog } from "@/features/sessions/components/delete-session-dialog";
import { EstimatedCost, PricingCoverage } from "@/components/cost";
import { useEffect, useRef } from "react";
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
import { AgentBadge, StatusBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Filters } from "@/components/filters";
import { Export } from "@/components/export";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";
import { useSessions } from "@/features/sessions/hooks/use-sessions";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { activityTime, tokenCount } from "@/lib/formatters";
const sortable = {
  lastActivity: "Last activity",
  turns: "Turns",
  tokens: "Tokens",
};

export default function Sessions() {
  const { params, update, link, listPosition } = useDashboard();
  const location = useLocation();
  const query = useSessions();
  const { data } = query;
  const panel = useRef<HTMLElement>(null);
  const positionKey = location.state?.listKey ?? location.key;
  const loaded = !!data;
  useEffect(() => {
    const saved = listPosition.current;
    if (!loaded || !saved || saved.key !== positionKey) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, saved.top);
      const table = panel.current?.querySelector(".table-scroll");
      if (table) table.scrollLeft = saved.left;
      listPosition.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [loaded, listPosition, positionKey]);
  const page = data?.pagination.page ?? 1;
  const pages = data?.pagination.totalPages ?? 0;
  useEffect(() => {
    if (data && !query.isFetching && page > Math.max(1, pages))
      update({ page: String(Math.max(1, pages)) }, true);
  }, [data, query.isFetching, page, pages, update]);
  const key = params.get("sort") ?? "lastActivity";
  const sort = (Object.hasOwn(sortable, key) ? key : "lastActivity") as keyof typeof sortable;
  const ascending = params.get("order") === "asc";
  return (
    <section ref={panel} className="panel panel--table">
      <div className="grid gap-4 p-4 md:p-6">
        <Filters search />
        <QueryState query={query} mode="list" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          {data && (
            <p role="status" className="text-sm muted">
              {data.pagination.total} matching{" "}
              {data.pagination.total === 1 ? "session" : "sessions"}
            </p>
          )}
          <div className="ml-auto">
            <Export scope="sessions" />
          </div>
        </div>
        {data && (
          <>
            <Coverage coverage={data.coverage} />
            {page > pages && pages > 0 && (
              <Button variant="outline" onClick={() => update({ page: "1" })}>
                Return to first page
              </Button>
            )}
          </>
        )}
      </div>
      {data && data.items.length > 0 && (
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
                <TableHead scope="col" className="numeric">
                  Estimated cost
                </TableHead>
                <TableHead scope="col">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.items.map((row) => {
                return (
                  <TableRow key={row.id}>
                    <TableHead scope="row">
                      <Link
                        className="text-link mono"
                        state={{ search: location.search, listKey: positionKey }}
                        onClick={(event) => {
                          listPosition.current = {
                            key: positionKey,
                            top: window.scrollY,
                            left: event.currentTarget.closest(".table-scroll")?.scrollLeft ?? 0,
                          };
                        }}
                        to={link(paths.session(row.id))}
                      >
                        {row.externalId}
                      </Link>
                    </TableHead>
                    <TableCell>
                      <AgentBadge id={row.agentId} />
                    </TableCell>
                    <TableCell title={row.project?.directory}>
                      {row.project?.name ?? "Unknown"}
                    </TableCell>
                    <TableCell className="mono">
                      {(row.models.length ? row.models : ["Unknown"]).map((model) => (
                        <div key={model}>{model}</div>
                      ))}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>{activityTime(row.lastActivityAt)}</TableCell>
                    <TableCell className="numeric mono">{row.turns}</TableCell>
                    <TableCell className="numeric mono">
                      {tokenCount(row.tokens)}
                      {row.partial && <span className="partial"> Partial</span>}
                    </TableCell>
                    <TableCell className="numeric">
                      <EstimatedCost cost={row.cost} />
                      <div className="text-xs muted">
                        <PricingCoverage cost={row.cost} />
                      </div>
                    </TableCell>
                    <TableCell>
                      <DeleteSessionDialog session={row} />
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
      )}
    </section>
  );
}
