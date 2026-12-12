import { isAxiosError } from "axios";
import type { UseQueryResult } from "@tanstack/react-query";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import { Empty, More } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { cleared } from "../hooks/query";

export function QueryState({
  query,
  mode,
}: {
  query: UseQueryResult<unknown>;
  mode: "overview" | "list" | "detail" | "history";
}) {
  const { incomplete, reset } = useDashboard();
  const status = isAxiosError(query.error) ? query.error.response?.status : null;
  if ((mode === "list" || mode === "overview") && (incomplete || status === 400))
    return (
      <div role="alert" className="panel flex flex-wrap items-center gap-3">
        <AlertTriangle size={16} />
        Check the selected dates and filters.
        <Button variant="outline" onClick={reset}>
          Reset filters
        </Button>
      </div>
    );
  if (query.isPending)
    return (
      <div role="status" aria-label="Loading data" className="grid gap-4">
        {mode === "overview" && (
          <div className="stat-grid stat-grid--three">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton className="h-28" key={i} />
            ))}
          </div>
        )}
        <div className={mode === "list" ? "grid gap-2" : "two-columns"}>
          {Array.from({ length: mode === "list" ? 8 : 2 }, (_, i) => (
            <Skeleton key={i} className={mode === "list" ? "h-12" : "h-64"} />
          ))}
        </div>
      </div>
    );
  if (query.isError) {
    if (!query.data && mode === "detail" && (status === 404 || status === 400))
      return (
        <Empty
          title="Session not found"
          hint="Return to the session list to choose another session."
        />
      );
    return (
      <div role="alert" className="panel flex flex-wrap items-center gap-3">
        <AlertTriangle className="text-[var(--warning)]" size={18} />
        {query.data
          ? "Refresh failed. Showing the last available data."
          : "Couldn’t load dashboard data."}
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  if (query.isFetching)
    return (
      <span role="status" className="muted flex items-center gap-2 text-xs">
        <LoaderCircle size={14} className="motion-safe:animate-spin" />
        Refreshing…
      </span>
    );
  return null;
}
export function Coverage({
  coverage,
}: {
  coverage: { hasHistory: boolean; hasMatchingData: boolean; hasUnplacedRecords: boolean };
}) {
  const { link, update, params } = useDashboard();
  if (!coverage.hasHistory)
    return (
      <Empty
        title="No session history yet"
        hint={<More to={link(paths.settings)}>Manage imports in Settings</More>}
      />
    );
  return (
    <>
      {!coverage.hasMatchingData && (
        <Empty
          title="No matching data"
          hint={
            <Button variant="outline" onClick={() => update({ ...cleared, query: null })}>
              Clear filters
            </Button>
          }
        />
      )}
      {coverage.hasUnplacedRecords && (
        <p className="panel-footnote flex items-center gap-2">
          <AlertTriangle size={16} />
          {params.get("range") === "all"
            ? "Records without timestamps are included in totals only."
            : "Records without timestamps are excluded. Select All time to include them."}
        </p>
      )}
    </>
  );
}
