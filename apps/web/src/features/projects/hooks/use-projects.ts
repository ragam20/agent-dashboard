import { useQuery } from "@tanstack/react-query";
import { useDashboard } from "@/hooks/use-dashboard";
import { filters } from "@/features/dashboard/hooks/query";
import { getProjects } from "../api/get-projects";

export function useProjects() {
  const { global, params, incomplete } = useDashboard();
  const query = new URLSearchParams(filters(global));
  query.set("page", params.get("page") ?? "1");
  query.set("limit", params.get("limit") ?? "20");
  const normalized = query.toString();
  return useQuery({
    queryKey: ["dashboard", "projects", normalized],
    queryFn: ({ signal }) => getProjects(normalized, signal),
    enabled: !incomplete,
  });
}
