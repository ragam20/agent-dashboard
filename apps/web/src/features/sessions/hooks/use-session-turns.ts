import { useQuery } from "@tanstack/react-query";
import { getSessionTurns } from "../api/get-session-turns";

export function useSessionTurns(id: string, page: number) {
  return useQuery({
    queryKey: ["sessions", "turns", id, page],
    queryFn: ({ signal }) => getSessionTurns(id, page, signal),
  });
}
