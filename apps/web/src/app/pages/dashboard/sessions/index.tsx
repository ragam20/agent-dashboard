import { useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Filters } from "@/components/filters";
import { Export } from "@/components/export";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";
import { useSessions } from "@/features/sessions/hooks/use-sessions";
import { useDashboard } from "@/hooks/use-dashboard";
import { SessionsTable } from "@/features/sessions/components/sessions-table";
export default function Sessions() {
  const { update, listPosition } = useDashboard();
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
  return (
    <section ref={panel} className="panel panel--table">
      <div className="grid gap-4 pb-4">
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
          <SessionsTable items={data.items} />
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
