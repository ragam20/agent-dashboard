import axios from "axios";
import type { ApiResponse } from "@/types/response";
import { pricingVersion, type PricingBody, type PricingVersion } from "@/types/model";
export async function createModelPricing(id: string, body: PricingBody) {
  const { data } = await axios.post<ApiResponse<PricingVersion>>(
    "/api/models/" + id + "/pricing",
    body,
  );
  if (!data.success) throw new Error("Unable to save pricing");
  return pricingVersion.parse(data.data);
}
