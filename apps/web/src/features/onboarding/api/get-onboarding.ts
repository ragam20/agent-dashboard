import axios from "axios";
import type { OnboardingConfiguration } from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

export const onboardingKey = ["onboarding"] as const;

export async function getOnboarding({ signal }: { signal: AbortSignal }) {
  const { data } = await axios.get<ApiResponse<OnboardingConfiguration>>("/api/onboarding", {
    signal,
  });
  if (data?.success !== true) throw new Error("Could not load onboarding configuration");
  return data.data;
}
