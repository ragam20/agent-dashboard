import { useQuery } from "@tanstack/react-query";
import { getDashboardFilters } from "../api/get-dashboard-filters";
export function useDashboardFilters(agent: string | null) {
  return useQuery({
    queryKey: ["dashboard", "filters", agent],
    queryFn: ({ signal }) => getDashboardFilters(agent, signal),
  });
}
