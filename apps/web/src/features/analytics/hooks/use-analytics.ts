import { useQuery } from "@tanstack/react-query";
import { getAnalytics } from "../api/get-analytics";
import { filters } from "@/features/dashboard/hooks/query";
import { useDashboard } from "@/hooks/use-dashboard";
export function useAnalytics() {
  const { params, incomplete } = useDashboard();
  const query = filters(params, false);
  return useQuery({
    queryKey: ["dashboard", "analytics", query],
    queryFn: ({ signal }) => getAnalytics(query, signal),
    enabled: !incomplete,
  });
}
