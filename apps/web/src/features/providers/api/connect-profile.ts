import { mutationApi } from "@/lib/mutation-api";
import { providerProfile, type ProviderId, type ProviderProfile } from "@/types/provider";
import type { ApiResponse } from "@/types/response";

export async function connectProfile(id: ProviderId) {
  const { data } = await mutationApi.post<ApiResponse<ProviderProfile>>(
    "/api/agents/" + id + "/profile/connect",
  );
  if (data?.success !== true) throw new Error("Could not connect provider");
  return providerProfile.parse(data.data);
}
