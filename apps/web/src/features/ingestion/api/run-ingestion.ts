import { mutationApi } from "@/lib/mutation-api";
import { z } from "zod";
import {
  diagnosticLabels,
  type IngestionDiagnostic,
  type IngestionResult,
} from "@/types/ingestion";
import type { ApiResponse } from "@/types/response";

const count = z.int().nonnegative();
const responseSchema = z.object({
  success: z.literal(true),
  timestamp: z.iso.datetime({ offset: true }),
  data: z.object({
    sources: count,
    files: count,
    sessions: count,
    events: count,
    skippedEvents: count,
    failedEvents: count,
    failures: count,
    diagnostics: z.partialRecord(
      z.enum(Object.keys(diagnosticLabels) as IngestionDiagnostic[]),
      count,
    ),
  }),
});

export async function runIngestion(
  action: "import" | "rescan" = "import",
): Promise<IngestionResult> {
  const { data } = await mutationApi.post<ApiResponse<IngestionResult>>(
    action === "rescan" ? "/api/sync/rescan" : "/api/ingestion",
  );
  const response = responseSchema.safeParse(data);
  if (!response.success) throw new Error("Invalid import response");
  return response.data.data;
}
