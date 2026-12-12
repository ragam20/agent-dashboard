import { createContext, useContext } from "react";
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
  prices: Prices;
  source: Scope;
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
  const sync = useSyncStatus();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const global = globalParams(params);
  const period = periodFor(global, context.now);
  function link(path: string, extra: Record<string, string> = {}) {
    const query = new URLSearchParams(global);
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
  const local = pathname === paths.sessions || pathname === paths.analytics;
  return {
    ...context,
    sync,
    refresh: () => {
      context.refresh();
      void sync.refresh();
    },
    params,
    global,
    period,
    link,
    update,
    scope: filtered(context.source, local ? params : global, period),
  };
}
