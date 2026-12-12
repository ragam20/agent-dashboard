import axios from "axios";
import type { OnboardingConfiguration, SourceInput } from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

export async function updateSources(sources: SourceInput[]) {
  const { data } = await axios.put<ApiResponse<OnboardingConfiguration>>("/api/agent-sources", {
    sources,
  });
  if (data?.success !== true) throw new Error("Could not save sources");
  return data.data;
}
