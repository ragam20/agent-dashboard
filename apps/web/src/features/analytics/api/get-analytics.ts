import { getData } from "@/lib/get-data";
import { analytics } from "@/types/analytics";
export function getAnalytics(params: string, signal: AbortSignal) {
  return getData("/api/dashboard/analytics", analytics, signal, params);
}
