import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { allowed, counter, nonNegative } from "./columns.ts";
import { factColumns, factConstraints } from "./facts.ts";

const eventTypes = [
  "session_started",
  "turn_started",
  "turn_completed",
  "turn_failed",
  "turn_cancelled",
  "model_activity",
  "model_changed",
  "tool_called",
  "tool_result",
  "context_compacted",
  "subagent_started",
  "subagent_finished",
  "error",
] as const;
const statuses = ["success", "failure", "cancelled"] as const;

export const activityEvents = sqliteTable(
  "activity_events",
  {
    ...factColumns(),
    eventType: text("event_type", { enum: eventTypes }).notNull(),
    toolName: text("tool_name"),
    toolCallId: text("tool_call_id"),
    status: text("status", { enum: statuses }),
    relatedExternalSessionId: text("related_external_session_id"),
    sourceOrder: counter("source_order"),
  },
  (t) => [
    ...factConstraints("activity_events", t),
    index("activity_events_model_idx").on(t.modelId, t.agentId),
    index("activity_events_tool_call_idx").on(t.sessionId, t.toolCallId),
    allowed(t.eventType, eventTypes),
    allowed(t.status, statuses),
    ...nonNegative(t.sourceOrder),
  ],
);
