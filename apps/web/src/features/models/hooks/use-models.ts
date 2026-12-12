import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getModels } from "../api/get-models";
import { useDashboard } from "@/hooks/use-dashboard";

export function useModels() {
  const { global, params, incomplete } = useDashboard();
  const query = new URLSearchParams(global);
  for (const key of ["page", "limit"]) if (params.has(key)) query.set(key, params.get(key)!);
  query.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
  query.sort();
  const filters = query.toString();
  const client = useQueryClient();
  const result = useQuery({
    queryKey: ["models", "list", filters],
    queryFn: ({ signal }) => getModels(filters, signal),
    enabled: !incomplete,
  });
  const { data, dataUpdatedAt } = result;
  useEffect(() => {
    if (!data) return;
    const next = Math.min(...data.items.map((item) => item.pricing?.nextEffectiveFrom ?? Infinity));
    if (!Number.isFinite(next)) return;
    // Schedule relative to the server snapshot even if the browser clock differs.
    const deadline = dataUpdatedAt + (next - data.asOf);
    let timer: number;
    function schedule() {
      const delay = deadline - Date.now();
      if (delay <= 0) void client.invalidateQueries({ queryKey: ["models"] });
      else timer = window.setTimeout(schedule, Math.min(delay, 2147483647));
    }
    schedule();
    return () => window.clearTimeout(timer);
  }, [data, dataUpdatedAt, client]);
  return result;
}
