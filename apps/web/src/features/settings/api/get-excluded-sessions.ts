import { getData } from "@/lib/get-data";
import { exclusions } from "@/types/session-management";
export function getExcludedSessions(filters: string, signal: AbortSignal) {
  return getData("/api/sessions/excluded", exclusions, signal, filters);
}
