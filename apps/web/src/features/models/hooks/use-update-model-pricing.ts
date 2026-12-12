import { useMutation } from "@tanstack/react-query";
import type { PricingBody } from "@/types/model";
import { updateModelPricing } from "../api/update-model-pricing";
import { usePricingSaved } from "./use-model-pricing";
export function useUpdateModelPricing(id: string, pricingId: string) {
  const onSuccess = usePricingSaved();
  return useMutation({
    retry: false,
    mutationFn: (body: PricingBody) => updateModelPricing(id, body, pricingId),
    onSuccess,
  });
}
