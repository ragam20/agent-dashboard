import { getData } from "@/lib/get-data";
import { projectsResponse } from "@/types/project";

export function getProjects(params: string, signal: AbortSignal) {
  return getData("/api/dashboard/projects", projectsResponse, signal, params);
}
