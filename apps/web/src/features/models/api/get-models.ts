import { getData } from "@/lib/get-data";
import { modelsResponse } from "@/types/model";
export function getModels(filters: string, signal: AbortSignal) {
  return getData("/api/models", modelsResponse, signal, filters);
}
