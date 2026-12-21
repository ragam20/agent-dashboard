import { costSummary } from "./cost";
import { z } from "zod";
import { agentId } from "@/types/agent";

export const countSchema = z.int().nonnegative();
export const decimal = z.string().regex(/^\d+$/);
export const tokens = z.object({
  input: decimal.nullable(),
  output: decimal.nullable(),
  cacheRead: decimal.nullable(),
  cacheWrite: decimal.nullable(),
  total: decimal,
  partial: z.boolean(),
});
export const project = z.object({ id: z.string(), name: z.string(), directory: z.string() });
export const status = z.enum(["Running", "Idle", "Unknown"]);
export const identity = z.object({
  id: z.string(),
  agentId,
  externalId: z.string(),
  project: project.nullable(),
  status,
  startedAt: countSchema.nullable(),
  lastActivityAt: countSchema.nullable(),
});
export const coverage = z.object({
  hasHistory: z.boolean(),
  hasMatchingData: z.boolean(),
  hasUnplacedRecords: z.boolean(),
});
const summary = identity.extend({ models: z.array(z.string()), turns: countSchema });

export const pagination = z.object({
  page: countSchema,
  limit: countSchema,
  total: countSchema,
  totalPages: countSchema,
});
const nullableText = z.string().nullable();
const usage = tokens.extend({ reasoning: decimal.nullable() });
const reference = z.object({
  id: z.uuid().nullable(),
  externalId: z.string(),
  status: status.nullable(),
  lastActivityAt: countSchema.nullable(),
});
export const sessionDetail = summary.extend({
  cost: costSummary,
  treeCost: costSummary,
  tokens: usage,
  treeTokens: usage,
  workingDirectory: nullableText,
  toolCalls: countSchema,
  descendantCount: countSchema,
  parent: reference.nullable(),
  children: z.array(reference),
  tools: z.array(
    z.object({
      name: nullableText,
      calls: countSchema,
      success: countSchema,
      failure: countSchema,
      cancelled: countSchema,
      unknown: countSchema,
    }),
  ),
});
export const timeline = z.object({
  pagination,
  items: z.array(
    z.object({
      id: z.uuid(),
      type: z.enum([
        "session_started",
        "turn_started",
        "turn_completed",
        "turn_failed",
        "turn_cancelled",
        "model_activity",
        "model_changed",
        "tool_called",
        "tool_result",
        "token_usage",
        "context_compacted",
        "subagent_started",
        "subagent_finished",
        "error",
      ]),
      occurredAt: countSchema.nullable(),
      turnId: z.uuid().nullable(),
      externalTurnId: nullableText,
      model: nullableText,
      reasoningEffort: nullableText,
      toolName: nullableText,
      status: z.enum(["success", "failure", "cancelled"]).nullable(),
      tokens: usage.nullable(),
      relatedSession: reference.nullable(),
    }),
  ),
});
export const turnHistory = z.object({
  pagination,
  items: z.array(
    z.object({
      id: z.uuid(),
      externalId: nullableText,
      startedAt: countSchema.nullable(),
      endedAt: countSchema.nullable(),
      durationMs: countSchema.nullable(),
      outcome: z.enum(["completed", "failed", "cancelled"]).nullable(),
      models: z.array(z.string()),
      reasoningEfforts: z.array(z.string()),
      toolCalls: countSchema,
      tokens: usage,
    }),
  ),
});
export type TimelineItem = z.infer<typeof timeline>["items"][number];
export type SessionReference = z.infer<typeof reference>;
export type SessionTokens = z.infer<typeof usage>;
export const sessionList = z.object({
  items: z.array(
    summary.extend({
      cost: costSummary,
      tokens: decimal,
      hasUsage: z.boolean(),
      partial: z.boolean(),
    }),
  ),
  coverage,
  pagination,
});
export type SessionDetail = z.infer<typeof sessionDetail>;
export type SessionList = z.infer<typeof sessionList>;
