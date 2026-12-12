import { useQuery } from "@tanstack/react-query";
import { getSessionTimeline } from "../api/get-session-timeline";

export function useSessionTimeline(
  id: string,
  view: "activity" | "models",
  turnId: string | null,
  page: number,
) {
  return useQuery({
    queryKey: ["sessions", "timeline", id, view, turnId, page],
    queryFn: ({ signal }) => getSessionTimeline(id, view, turnId, page, signal),
  });
}
