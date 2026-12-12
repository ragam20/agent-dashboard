import { getData } from "@/lib/get-data";
import { pricingVersion } from "@/types/model";
export function getModelPricing(id: string, signal: AbortSignal) {
  return getData("/api/models/" + id + "/pricing", pricingVersion.array(), signal);
}
