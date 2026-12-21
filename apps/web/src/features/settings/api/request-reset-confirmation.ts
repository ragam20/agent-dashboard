import { z } from "zod";
import { mutationApi } from "@/lib/mutation-api";
import type { ApiResponse } from "@/types/response";

export async function requestResetConfirmation() {
  const { data } = await mutationApi.post<ApiResponse<{ confirmation: string }>>(
    "/api/settings/reset/confirmation",
  );
  if (data?.success !== true) throw new Error("Could not get a reset code");
  return z.uuidv4().parse(data.data.confirmation);
}
