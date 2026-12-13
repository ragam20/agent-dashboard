import { isLocalRequestRequired, localRequestRequired, mutationApi } from "@/lib/mutation-api";
import axios from "axios";
import { z } from "zod";
import type { ApiResponse } from "@/types/response";

const response = z.object({
  success: z.literal(true),
  data: z.object({ path: z.string().min(1) }),
});
const messages: Record<string, string> = {
  BACKUP_IN_PROGRESS: "A backup is already running. Wait for it to finish before trying again.",
  BACKUP_PERMISSION_DENIED:
    "The backup directory is not writable. Check its permissions and try again.",
  BACKUP_DISK_FULL: "There is not enough space to save the backup. Free up space and try again.",
  DATABASE_BUSY: "The database is busy. Try again shortly.",
};

export async function createBackup() {
  try {
    const { data } = await mutationApi.post("/api/backups");
    return response.parse(data).data;
  } catch (error) {
    if (isLocalRequestRequired(error)) throw new Error(localRequestRequired);
    if (axios.isAxiosError<ApiResponse<never>>(error)) {
      if (!error.response || error.response.status === 502) {
        throw new Error(
          "Could not confirm the backup. Check the local server and backup directory before trying again.",
        );
      }
      const body = error.response.data;
      if (body?.success === false && Object.hasOwn(messages, body.errorInfo?.code)) {
        throw new Error(messages[body.errorInfo.code]);
      }
    }
    throw new Error("Could not create the backup. Try again.");
  }
}
