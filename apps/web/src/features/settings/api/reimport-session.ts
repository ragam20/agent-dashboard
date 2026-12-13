import { mutationApi } from "@/lib/mutation-api";
import { restored, type Target } from "@/types/session-management";
import type { ApiResponse } from "@/types/response";
export async function reimportSession({ agentId, externalSessionId }: Target) {
  const { data } = await mutationApi.post<ApiResponse<unknown>>("/api/sessions/reimport", {
    agentId,
    externalSessionId,
  });
  if (!data.success) throw new Error("Reimport failed");
  return restored.parse(data.data);
}
