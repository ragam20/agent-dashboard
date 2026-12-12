import { getData } from "@/lib/get-data";
import { sessionList } from "@/types/session";
export function getSessions(params: string, signal: AbortSignal) {
  return getData("/api/sessions", sessionList, signal, params);
}
