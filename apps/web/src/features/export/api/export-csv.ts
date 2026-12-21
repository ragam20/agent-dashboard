import { localRequestRequired } from "@/lib/mutation-api";
import axios from "axios";
import type { ApiResponse } from "@/types/response";

export const exportLabels = {
  sessions: "Session summaries",
  token: "Token usage",
  cost: "Estimated costs",
  activity: "Activity metadata",
  pricing: "Model pricing",
} as const;
export type ExportDataset = keyof typeof exportLabels;

async function exportError(error: unknown) {
  const fallback = "Could not prepare the CSV. Try again.";
  if (!axios.isAxiosError<Blob>(error) || !error.response || error.response.status === 502) {
    return "Could not reach Agent Dashboard. Check that the local server is running and try again.";
  }
  if (!(error.response.data instanceof Blob)) return fallback;
  try {
    const body: ApiResponse<never> = JSON.parse(await error.response.data.text());
    if (body.success === false) {
      if (body.errorInfo.code === "LOCAL_REQUEST_REQUIRED") return localRequestRequired;
      if (body.errorInfo.code === "VALIDATION_ERROR")
        return "Check your export filters and try again.";
      if (body.errorInfo.code === "DATABASE_BUSY")
        return "The database is busy. Try again shortly.";
    }
  } catch {
    // The response may come from a proxy with a non-JSON error page.
  }
  return fallback;
}

export async function exportCsv({
  dataset,
  filters,
}: {
  dataset: ExportDataset;
  filters: URLSearchParams;
}) {
  const params = new URLSearchParams(filters);
  params.set("dataset", dataset);
  const response = await axios
    .get<Blob>("/api/exports/csv", { params, responseType: "blob" })
    .catch(async (error: unknown) => {
      throw new Error(await exportError(error));
    });
  const type = String(response.headers["content-type"] ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (type !== "text/csv" || !(response.data instanceof Blob)) {
    throw new Error("Agent Dashboard returned an unexpected export response. Try again.");
  }
  const disposition = String(response.headers["content-disposition"] ?? "");
  const name = /(?:^|;)\s*filename\s*=\s*"?([\w.-]+\.csv)"?(?:\s*;|\s*$)/i.exec(disposition)?.[1];
  return { blob: response.data, name: name ?? `agent-dashboard-${dataset}.csv` };
}
