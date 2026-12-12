import { getData } from "@/lib/get-data";
import { filterOptions } from "@/types/overview";
export function getDashboardFilters(agent: string | null, signal: AbortSignal) {
  return getData(
    "/api/dashboard/filters",
    filterOptions,
    signal,
    agent === null ? undefined : new URLSearchParams({ agent }).toString(),
  );
}
