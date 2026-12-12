import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getModelPricing } from "../api/get-model-pricing";
export function useModelPricing(id: string) {
  return useQuery({
    queryKey: ["models", "pricing", id],
    queryFn: ({ signal }) => getModelPricing(id, signal),
  });
}
export function usePricingSaved() {
  const client = useQueryClient();
  return () =>
    Promise.all(
      ["models", "dashboard", "sessions"].map((key) =>
        client.invalidateQueries({ queryKey: [key] }),
      ),
    );
}
