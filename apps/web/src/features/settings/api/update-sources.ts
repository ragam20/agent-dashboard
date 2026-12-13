import { mutationApi } from "@/lib/mutation-api";
import type { OnboardingConfiguration, SourceInput } from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

export async function updateSources(sources: SourceInput[]) {
  const { data } = await mutationApi.put<ApiResponse<OnboardingConfiguration>>(
    "/api/agent-sources",
    {
      sources,
    },
  );
  if (data?.success !== true) throw new Error("Could not save sources");
  return data.data;
}
