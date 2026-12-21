import { isLocalRequestRequired, localRequestRequired } from "@/lib/mutation-api";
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
  group,
}: {
  query: UseQueryResult<unknown>;
  group?: string;
  mode: "analytics" | "overview" | "list" | "detail" | "history";
}) {
  const { incomplete, reset, refreshing } = useDashboard();
  const status = isAxiosError(query.error) ? query.error.response?.status : null;
  if (
    (mode === "list" || mode === "overview" || mode === "analytics") &&
    (incomplete || status === 400)
  )
    return (
      <div role="alert" className="panel flex flex-wrap items-center gap-3">
        <AlertTriangle size={16} />
        Check the selected dates and filters.
        <Button variant="outline" onClick={reset}>
          Reset filters
        </Button>
      </div>
    );
  if (mode === "overview" && query.isPending)
    return (
      <div role="status" aria-label="Loading data" className="grid gap-6">
        <div className="overview-grid">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  const cards = group === "model" ? 2 : group === "token" ? 4 : 3;
  if (query.isPending)
    return (
      <div role="status" aria-label="Loading data" className="grid gap-4">
        {mode === "analytics" && (
          <div
            className={
              cards === 2
                ? "two-columns"
                : cards === 3
                  ? "stat-grid stat-grid--three"
                  : "stat-grid stat-grid--overview"
            }
          >
            {Array.from({ length: cards }, (_, i) => (
              <Skeleton className="h-28" key={i} />
            ))}
          </div>
        )}
        <div
          className={
            mode === "list" || (mode === "analytics" && group !== "model")
              ? "grid gap-2"
              : "two-columns"
          }
        >
          {Array.from({ length: mode === "list" ? 8 : group === "activity" ? 1 : 2 }, (_, i) => (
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
        {isLocalRequestRequired(query.error)
          ? localRequestRequired
          : status === undefined || status === 502
            ? "Couldn’t reach Agent Dashboard. Check that the local server is running."
            : query.data
              ? "Refresh failed. Showing the last available data."
              : "Couldn’t load dashboard data."}
        <Button variant="outline" onClick={() => void query.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  if (query.isFetching && !refreshing)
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
  projects = false,
}: {
  projects?: boolean;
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
          title={projects ? "No matching projects" : "No matching data"}
          hint={
            <Button
              variant="outline"
              onClick={() =>
                update(
                  projects
                    ? { agent: null, range: "all", from: null, to: null }
                    : { ...cleared, query: null },
                )
              }
            >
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
