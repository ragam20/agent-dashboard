import { getData } from "@/lib/get-data";
import { sessionDetail } from "@/types/session";
export function getSession(id: string, signal: AbortSignal) {
  return getData("/api/sessions/" + encodeURIComponent(id), sessionDetail, signal);
}
