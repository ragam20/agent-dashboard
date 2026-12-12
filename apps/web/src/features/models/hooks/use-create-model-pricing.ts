import { useMutation } from "@tanstack/react-query";
import type { PricingBody } from "@/types/model";
import { createModelPricing } from "../api/create-model-pricing";
import { usePricingSaved } from "./use-model-pricing";
export function useCreateModelPricing(id: string) {
  const onSuccess = usePricingSaved();
  return useMutation({
    retry: false,
    mutationFn: (body: PricingBody) => createModelPricing(id, body),
    onSuccess,
  });
}
