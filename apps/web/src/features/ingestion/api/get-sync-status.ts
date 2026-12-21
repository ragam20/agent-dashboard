import axios from "axios";
import { z } from "zod";
import { agentId } from "@/types/agent";
import { diagnosticLabels, type IngestionDiagnostic } from "@/types/ingestion";
import type { ApiResponse } from "@/types/response";

export const syncKey = ["sync-status"] as const;
const count = z.int().nonnegative();
const timestamp = count.max(8640000000000000).nullable();
const diagnostic = z.enum(Object.keys(diagnosticLabels) as IngestionDiagnostic[]);
const source = z.object({
  sourceId: z.string().min(1),
  agentId,
  enabled: z.boolean(),
  watching: z.boolean(),
  syncing: z.boolean(),
  lastAttemptAt: timestamp,
  lastSyncedAt: timestamp,
  importedSessions: count,
  importedEvents: count,
  skippedEvents: count,
  failedEvents: count,
  lastErrorCode: diagnostic.nullable(),
  diagnostics: z.partialRecord(diagnostic, count),
});
export type SyncSource = z.infer<typeof source>;
const response = z.object({
  success: z.literal(true),
  timestamp: z.iso.datetime({ offset: true }),
  data: z.object({ sources: z.array(source) }),
});

export async function getSyncStatus({ signal }: { signal: AbortSignal }) {
  const { data } = await axios.get<ApiResponse<{ sources: SyncSource[] }>>("/api/sync/status", {
    signal,
  });
  return response.parse(data).data.sources;
}
