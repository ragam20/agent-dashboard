import { useQuery } from "@tanstack/react-query";
import { getSessions } from "../api/get-sessions";
import { filters } from "@/features/dashboard/hooks/query";
import { useDashboard } from "@/hooks/use-dashboard";
export function useSessions(recent = false) {
  const { params, incomplete } = useDashboard();
  const query = recent
    ? filters(params) + "&page=1&limit=5&sort=lastActivity&order=desc"
    : filters(params, true);
  return useQuery({
    queryKey: ["sessions", "list", query],
    queryFn: ({ signal }) => getSessions(query, signal),
    enabled: !incomplete,
  });
}
