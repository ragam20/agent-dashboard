import { useQuery } from "@tanstack/react-query";
import { getSyncStatus, syncKey, type SyncSource } from "../api/get-sync-status";

export function sourceStatus(source: SyncSource) {
  if (!source.enabled) return { label: "Disabled", color: "muted" };
  if (source.syncing) return { label: "Syncing…", color: "text-primary" };
  if (source.lastErrorCode) return { label: "Sync failed", color: "text-[var(--error)]" };
  if (!source.watching) return { label: "Watcher offline", color: "text-[var(--warning)]" };
  if (source.lastSyncedAt === null) return { label: "Waiting for first sync", color: "muted" };
  if (source.skippedEvents || source.failedEvents)
    return { label: "Watching with record warnings", color: "text-[var(--warning)]" };
  return { label: "Watching", color: "text-[var(--success)]" };
}

function summary(enabled: SyncSource[]) {
  if (!enabled.length) return "No active sources";
  if (enabled.some((source) => source.syncing)) return "Syncing history…";
  if (enabled.some((source) => source.lastErrorCode)) return "Sync failed";
  if (enabled.some((source) => !source.watching)) return "Watcher offline";
  if (enabled.some((source) => Object.values(source.diagnostics).some((count) => count > 0)))
    return "Sync warnings";
  if (enabled.some((source) => source.lastSyncedAt === null)) return "Waiting for first sync";
  return "Watching sources";
}

export function useSyncStatus() {
  const query = useQuery({
    queryKey: syncKey,
    queryFn: getSyncStatus,
    refetchInterval: ({ state }) =>
      state.data?.some(
        (source) => source.syncing || (source.enabled && source.lastAttemptAt === null),
      )
        ? 2000
        : 10000,
  });
  const sources = query.data ?? [];
  const enabled = sources.filter((source) => source.enabled);
  const busy = !query.isError && enabled.some((source) => source.syncing);
  const status = query.isError
    ? "Sync status unavailable"
    : query.isPending
      ? "Checking sources…"
      : summary(enabled);
  return {
    sources,
    busy,
    status,
    loading: query.isPending,
    failed: query.isError,
    updatedAt: query.dataUpdatedAt,
  };
}
