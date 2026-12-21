import { isAxiosError } from "axios";
import { isLocalRequestRequired, localRequestRequired, mutationApi } from "@/lib/mutation-api";
import type { ApiResponse } from "@/types/response";

export type ResetRequest = { scope: "providers" } | { scope: "factory"; confirmation: string };

export async function resetDashboard(request: ResetRequest) {
  try {
    const { data } = await mutationApi.post<ApiResponse<{ scope: ResetRequest["scope"] }>>(
      "/api/settings/reset",
      request,
    );
    if (data?.success !== true || data.data.scope !== request.scope)
      throw new Error("Unexpected reset response");
  } catch (error) {
    if (isLocalRequestRequired(error)) throw new Error(localRequestRequired);
    if (isAxiosError<ApiResponse<never>>(error)) {
      const body = error.response?.data;
      if (body?.success === false && body.errorInfo.code === "RESET_CONFIRMATION_INVALID")
        throw new Error("This code is no longer valid. Reopen Factory reset for a new code.");
      if (body?.success === false && body.errorInfo.code === "BACKUP_IN_PROGRESS")
        throw new Error("Wait for the backup to finish, then try again.");
    }
    throw new Error("Could not confirm the reset. Refresh the dashboard before trying again.");
  }
}
