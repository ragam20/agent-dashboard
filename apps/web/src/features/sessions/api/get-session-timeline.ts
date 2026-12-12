import { getData } from "@/lib/get-data";
import { timeline } from "@/types/session";

export function getSessionTimeline(
  id: string,
  view: "activity" | "models",
  turnId: string | null,
  page: number,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ view, page: String(page) });
  if (turnId) params.set("turnId", turnId);
  return getData(
    "/api/sessions/" + encodeURIComponent(id) + "/timeline",
    timeline,
    signal,
    params.toString(),
  );
}
