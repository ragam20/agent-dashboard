import { localRequestRequired } from "@/lib/mutation-api";
import { isAxiosError } from "axios";
import type { QueryClient } from "@tanstack/react-query";
import { onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { syncKey } from "@/features/ingestion/api/get-sync-status";
export function errorCode(error: unknown): string {
  return isAxiosError(error) && error.response && error.response.status !== 502
    ? (error.response.data?.errorInfo?.code ?? "FAILED")
    : "NETWORK";
}
const errors: Record<string, string> = {
  LOCAL_REQUEST_REQUIRED: localRequestRequired,
  SESSION_NOT_FOUND: "This session is no longer available.",
  SOURCE_NOT_FOUND: "The original session file could not be found.",
  SOURCE_UNREADABLE: "The original session files could not be read.",
  OUTSIDE_SOURCE: "Check the source symlink and save the correct directory in Settings.",
  SOURCE_CHANGED: "The source changed during replay. Try again.",
  SOURCE_DISABLED: "Enable this agent source first.",
  INCOMPLETE_SOURCE: "The source does not yet contain enough session metadata.",
  RELATION_CONFLICT: "Conflicting session relationships prevent this operation.",
  ANCESTOR_EXCLUDED: "Restore the excluded parent first.",
  DATABASE_BUSY: "The database is busy. Try again.",
  VALIDATION_ERROR: "Check the agent and session ID.",
  DELETION_PREVIEW_CHANGED: "The branch changed. Review the new counts and confirm again.",
  NETWORK: "The outcome is uncertain. Check the local server and its latest state before retrying.",
};
export function message(code: string) {
  return (
    (Object.hasOwn(errors, code) ? errors[code] : undefined) ??
    "The operation could not be completed. Try again."
  );
}
export async function refreshHistory(client: QueryClient, deletedId?: string) {
  client.removeQueries({
    predicate: (q) =>
      (!q.isActive() || q.queryKey[2] === deletedId) &&
      q.queryKey[0] === "sessions" &&
      ["detail", "timeline", "turns"].includes(String(q.queryKey[1])),
  });
  await Promise.all(
    [["dashboard"], ["sessions"], ["models"], syncKey, onboardingKey].map((queryKey) =>
      client.invalidateQueries({
        queryKey,
        predicate: (q) => q.queryKey[1] !== "deletion-preview",
      }),
    ),
  );
}
