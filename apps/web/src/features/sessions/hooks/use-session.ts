import { useQuery } from "@tanstack/react-query";
import { getSession } from "../api/get-session";
export function useSession(id: string) {
  return useQuery({
    queryKey: ["sessions", "detail", id],
    queryFn: ({ signal }) => getSession(id, signal),
  });
}
