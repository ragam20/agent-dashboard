import { useQuery } from "@tanstack/react-query";
import { getOverview } from "../api/get-overview";
import { filters } from "@/features/dashboard/hooks/query";
import { useDashboard } from "@/hooks/use-dashboard";
export function useOverview() {
  const { params, incomplete } = useDashboard();
  const query = filters(params, false);
  return useQuery({
    queryKey: ["dashboard", "overview", query],
    queryFn: ({ signal }) => getOverview(query, signal),
    enabled: !incomplete,
  });
}
