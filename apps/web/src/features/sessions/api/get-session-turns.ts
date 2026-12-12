import { getData } from "@/lib/get-data";
import { turnHistory } from "@/types/session";

export function getSessionTurns(id: string, page: number, signal: AbortSignal) {
  return getData(
    "/api/sessions/" + encodeURIComponent(id) + "/turns",
    turnHistory,
    signal,
    "page=" + page,
  );
}
