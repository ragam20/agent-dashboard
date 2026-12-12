import { useQuery } from "@tanstack/react-query";
import { getExcludedSessions } from "../api/get-excluded-sessions";
export function useExcludedSessions(agent: string, query: string, page: number) {
  const filters = new URLSearchParams({
    query: query.trim(),
    page: String(page),
    ...(agent ? { agent } : {}),
  }).toString();
  return useQuery({
    queryKey: ["sessions", "excluded", filters],
    queryFn: ({ signal }) => getExcludedSessions(filters, signal),
  });
}
