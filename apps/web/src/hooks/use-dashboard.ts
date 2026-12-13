import { useReimportSession } from "@/features/settings/hooks/use-reimport-session";
import { useQueryClient } from "@tanstack/react-query";
import { advanced } from "@/features/dashboard/hooks/query";
import { createContext, useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useSearchParams } from "react-router";
import { paths } from "@/config/paths";
import { periodFor } from "@/lib/dates";
import { globalParams, filtered } from "@/lib/filters";
import { useSyncStatus } from "@/features/ingestion/hooks/use-sync-status";
import { syncKey } from "@/features/ingestion/api/get-sync-status";
import type { Ingestion } from "@/features/ingestion/hooks/use-ingestion";
import type { Prices, Scope } from "@/types/dashboard";
import type { OnboardingConfiguration } from "@/types/onboarding";

export type WorkspaceState = {
  configuration: OnboardingConfiguration;
  ingestion: Ingestion;
  now: number;
};
export const DashboardContext = createContext<ReturnType<typeof useDashboardState> | null>(null);
export function useDashboard() {
  return useContext(DashboardContext)!;
}
export function useDashboardState(context: WorkspaceState) {
  const client = useQueryClient();
  const sync = useSyncStatus();
  const reimport = useReimportSession();
  const [refreshedAt, setRefreshedAt] = useState(0);
  const [refreshState, setRefreshState] = useState({
    pending: false,
    failed: false,
    syncUpdatedAt: 0,
  });
  const listPosition = useRef<{ key: string; top: number; left: number } | null>(null);
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const global = globalParams(params);
  const now = Math.max(context.now, refreshedAt);
  const period = periodFor(global, now);

  async function refresh() {
    if (refreshState.pending) return;
    // Commit the new relative date range before selecting the active queries.
    flushSync(() => {
      setRefreshedAt(Date.now());
      setRefreshState((state) => ({ ...state, pending: true, failed: false }));
    });
    let failed = true;
    try {
      const queries = client.getQueryCache().findAll({
        type: "active",
        predicate: ({ queryKey: [root] }) =>
          root === "dashboard" || root === "sessions" || root === "models" || root === syncKey[0],
      });
      const results = await Promise.allSettled(
        queries.map(({ queryKey }) =>
          client.refetchQueries(
            { queryKey, exact: true },
            { throwOnError: true, cancelRefetch: false },
          ),
        ),
      );
      failed = results.some(({ status }) => status === "rejected");
    } finally {
      setRefreshState({
        pending: false,
        failed,
        syncUpdatedAt: client.getQueryState(syncKey)?.dataUpdatedAt ?? 0,
      });
    }
  }
  function link(path: string, extra: Record<string, string> = {}) {
    const query = new URLSearchParams(global);
    if (
      (path === paths.sessions || path === paths.overview || path === paths.analytics) &&
      (pathname === paths.overview || pathname === paths.sessions || pathname === paths.analytics)
    ) {
      for (const key of advanced) for (const value of params.getAll(key)) query.append(key, value);
    }
    for (const [key, value] of Object.entries(extra)) query.set(key, value);
    return path + (query.size ? "?" + query : "");
  }
  function update(values: Record<string, string | string[] | null>, replace = false) {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [key, value] of Object.entries(values)) {
      next.delete(key);
      if (Array.isArray(value)) value.forEach((item) => next.append(key, item));
      else if (value) next.set(key, value);
    }
    setParams(next, { replace });
  }
  const incomplete = params.get("range") === "custom" && (!params.get("from") || !params.get("to"));
  return {
    ...context,
    now,
    listPosition,
    reimport,
    sync,
    refresh,
    refreshing: refreshState.pending,
    refreshFailed: refreshState.failed,
    refreshedSyncAt: refreshState.syncUpdatedAt,
    params,
    global,
    period,
    link,
    update,
    incomplete,
    reset: () => setParams({}),
  };
}

// Temporary data for pages that still use the local analytics helpers.
const source: Scope = { sessions: [], turns: [], events: [], usage: [] };
const prices: Prices = {};
export function useLegacyDashboard() {
  const context = useDashboard();
  return { ...context, source, prices, scope: filtered(source, context.global, context.period) };
}
