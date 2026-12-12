import { useReimportSession } from "@/features/settings/hooks/use-reimport-session";
import { useQueryClient } from "@tanstack/react-query";
import { advanced } from "@/features/dashboard/hooks/query";
import { createContext, useContext, useRef } from "react";
import { useLocation, useSearchParams } from "react-router";
import { paths } from "@/config/paths";
import { periodFor } from "@/lib/dates";
import { globalParams, filtered } from "@/lib/filters";
import { useSyncStatus } from "@/features/ingestion/hooks/use-sync-status";
import type { Ingestion } from "@/features/ingestion/hooks/use-ingestion";
import type { Prices, Scope } from "@/types/dashboard";
import type { OnboardingConfiguration } from "@/types/onboarding";

export type WorkspaceState = {
  configuration: OnboardingConfiguration;
  ingestion: Ingestion;
  now: number;
  refresh: () => void;
  refreshing: boolean;
  refreshFailed: boolean;
};
export const DashboardContext = createContext<ReturnType<typeof useDashboardState> | null>(null);
export function useDashboard() {
  return useContext(DashboardContext)!;
}
export function useDashboardState(context: WorkspaceState) {
  const client = useQueryClient();
  const sync = useSyncStatus();
  const reimport = useReimportSession();
  const listPosition = useRef<{ key: string; top: number; left: number } | null>(null);
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const global = globalParams(params);
  const period = periodFor(global, context.now);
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
    listPosition,
    reimport,
    sync,
    refresh: () => {
      context.refresh();
      for (const key of ["dashboard", "sessions", "models"])
        void client.invalidateQueries({ queryKey: [key] });
      void sync.refresh();
    },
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
