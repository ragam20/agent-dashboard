import { mutationApi } from "@/lib/mutation-api";
import type { OnboardingConfiguration, SourceInput } from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

export async function completeOnboarding(sources: SourceInput[]) {
  const { data } = await mutationApi.post<ApiResponse<OnboardingConfiguration>>("/api/onboarding", {
    sources,
  });
  if (data?.success !== true) throw new Error("Could not complete onboarding");
  return data.data;
}
