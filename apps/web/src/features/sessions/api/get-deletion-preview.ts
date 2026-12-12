import { getData } from "@/lib/get-data";
import { preview } from "@/types/session-management";
export function getDeletionPreview(id: string, signal: AbortSignal) {
  return getData("/api/sessions/" + encodeURIComponent(id) + "/deletion-preview", preview, signal);
}
