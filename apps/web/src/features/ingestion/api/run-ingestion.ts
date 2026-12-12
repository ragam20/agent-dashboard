import axios from "axios";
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
    diagnostics: z.partialRecord(
      z.enum(Object.keys(diagnosticLabels) as IngestionDiagnostic[]),
      count,
    ),
  }),
});

export async function runIngestion(): Promise<IngestionResult> {
  const { data } = await axios.post<ApiResponse<IngestionResult>>("/api/ingestion");
  const response = responseSchema.safeParse(data);
  if (!response.success) throw new Error("Invalid import response");
  return response.data.data;
}
