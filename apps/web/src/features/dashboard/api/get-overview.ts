import { getData } from "@/lib/get-data";
import { overview } from "@/types/overview";
export function getOverview(params: string, signal: AbortSignal) {
  return getData("/api/dashboard/overview", overview, signal, params);
}
