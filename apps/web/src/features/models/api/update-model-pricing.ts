import { mutationApi } from "@/lib/mutation-api";
import type { ApiResponse } from "@/types/response";
import { pricingVersion, type PricingBody, type PricingVersion } from "@/types/model";
export async function updateModelPricing(id: string, body: PricingBody, pricingId: string) {
  const { data } = await mutationApi.put<ApiResponse<PricingVersion>>(
    "/api/models/" + id + "/pricing/" + pricingId,
    body,
  );
  if (!data.success) throw new Error("Unable to save pricing");
  return pricingVersion.parse(data.data);
}
