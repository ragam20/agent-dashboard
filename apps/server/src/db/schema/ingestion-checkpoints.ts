import { resumeSchema, type Resume } from "../../services/ingestion/resume.ts";
import { sql } from "drizzle-orm";
import { check, customType, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import type { Diagnostics } from "../../types/ingestion.ts";
import { agentSources } from "./agent-sources.ts";
import {
  counter,
  createdAt,
  errorCode,
  nonNegative,
  timestamp,
  updatedAt,
  uuid,
} from "./columns.ts";

const identifier = z.string().min(1);
const count = z
  .string()
  .regex(/^(0|[1-9]\d{0,18})$/)
  .refine((value) => value.length < 19 || value <= "9223372036854775807");
const context = {
  version: z.literal(1),
  externalSessionId: identifier,
  turnKey: identifier.optional(),
  modelIdentifier: identifier.optional(),
  reasoningEffort: identifier.optional(),
};
const state = z.discriminatedUnion("agentId", [
  z.strictObject({ ...context, agentId: z.literal("claude-code") }),
  z.strictObject({ ...context, agentId: z.literal("grok") }),
  z.strictObject({
    ...context,
    agentId: z.literal("codex"),
    counter: z
      .strictObject({
        lifecycleId: identifier,
        nextOrdinal: count,
        inputTokens: count,
        outputTokens: count,
        cacheReadTokens: count.nullable(),
        cacheWriteTokens: count.nullable(),
        reasoningTokens: count.nullable(),
      })
      .optional(),
  }),
]);

const parserState = customType<{ data: z.infer<typeof state> | null; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => JSON.stringify(state.parse(value)),
  fromDriver: (value) => state.safeParse(JSON.parse(value)).data ?? null,
});

export const ingestionCheckpoints = sqliteTable(
  "ingestion_checkpoints",
  {
    id: uuid(),
    agentSourceId: text("agent_source_id")
      .notNull()
      .references(() => agentSources.id, { onDelete: "cascade" }),
    filePath: text("file_path").notNull(),
    filePathKey: text("file_path_key").notNull(),
    fileIdentity: text("file_identity"),
    generation: counter("generation")
      .notNull()
      .default(sql`0`),
    byteOffset: counter("byte_offset")
      .notNull()
      .default(sql`0`),
    fileSize: counter("file_size").notNull(),
    lastModifiedAt: timestamp("last_modified_at"),
    resume: customType<{ data: Resume | null; driverData: string }>({
      dataType: () => "text",
      toDriver: (value) => JSON.stringify(resumeSchema.parse(value)),
      fromDriver: (value) => {
        try {
          return resumeSchema.safeParse(JSON.parse(value)).data ?? null;
        } catch {
          return null;
        }
      },
    })("resume"),
    parserState: parserState("parser_state"),
    diagnostics: text("diagnostics", { mode: "json" }).$type<Diagnostics>(),
    parserVersion: counter("parser_version").notNull(),
    skippedCount: counter("skipped_count")
      .notNull()
      .default(sql`0`),
    invalidCount: counter("invalid_count")
      .notNull()
      .default(sql`0`),
    lastAttemptAt: timestamp("last_attempt_at"),
    lastSyncedAt: timestamp("last_synced_at"),
    lastErrorCode: errorCode("last_error_code"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("ingestion_checkpoints_file_uq").on(t.agentSourceId, t.filePathKey),
    ...nonNegative(
      t.generation,
      t.byteOffset,
      t.fileSize,
      t.parserVersion,
      t.skippedCount,
      t.invalidCount,
    ),
    check("checkpoint_file_boundary", sql`${t.byteOffset} <= ${t.fileSize}`),
    check("checkpoint_state_json", sql`${t.parserState} IS NULL OR json_valid(${t.parserState})`),
  ],
);
