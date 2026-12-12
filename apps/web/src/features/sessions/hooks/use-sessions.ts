import { useQuery } from "@tanstack/react-query";
import { getSessions } from "../api/get-sessions";
import { filters } from "@/features/dashboard/hooks/query";
import { useDashboard } from "@/hooks/use-dashboard";
export function useSessions() {
  const { params, incomplete } = useDashboard();
  const query = filters(params, true);
  return useQuery({
    queryKey: ["sessions", "list", query],
    queryFn: ({ signal }) => getSessions(query, signal),
    enabled: !incomplete,
  });
}
