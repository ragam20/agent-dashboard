import { mutationApi } from "@/lib/mutation-api";
import { providerProfile, type ProviderId, type ProviderProfile } from "@/types/provider";
import type { ApiResponse } from "@/types/response";

export async function checkProfile(id: ProviderId, signal: AbortSignal) {
  const { data } = await mutationApi.post<ApiResponse<ProviderProfile>>(
    "/api/agents/" + id + "/profile/check",
    undefined,
    { signal },
  );
  if (data?.success !== true) throw new Error("Could not check provider");
  return providerProfile.parse(data.data);
}
