import { mutationApi } from "@/lib/mutation-api";
import { deleted } from "@/types/session-management";
import type { ApiResponse } from "@/types/response";
export async function deleteSession({ id, revision }: { id: string; revision: string }) {
  const { data } = await mutationApi.delete<ApiResponse<unknown>>(
    "/api/sessions/" + encodeURIComponent(id),
    { data: { revision } },
  );
  if (!data.success) throw new Error("Delete failed");
  return deleted.parse(data.data);
}
