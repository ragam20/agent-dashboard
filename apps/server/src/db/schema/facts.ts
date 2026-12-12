import { foreignKey, index, text, uniqueIndex, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import { createdAt, timestamp, uuid } from "./columns.ts";
import { models } from "./models.ts";
import { sessions } from "./sessions.ts";
import { turns } from "./turns.ts";

export function factColumns() {
  return {
    id: uuid(),
    agentId: text("agent_id").notNull(),
    sessionId: text("session_id").notNull(),
    turnId: text("turn_id"),
    modelId: text("model_id"),
    eventKey: text("event_key").notNull(),
    reasoningEffort: text("reasoning_effort"),
    occurredAt: timestamp("occurred_at"),
    createdAt: createdAt(),
  };
}

export function factConstraints(
  name: string,
  t: Record<keyof ReturnType<typeof factColumns>, SQLiteColumn>,
) {
  return [
    uniqueIndex(`${name}_event_uq`).on(t.agentId, t.eventKey),
    foreignKey({
      columns: [t.sessionId, t.agentId],
      foreignColumns: [sessions.id, sessions.agentId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.turnId, t.sessionId],
      foreignColumns: [turns.id, turns.sessionId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.modelId, t.agentId],
      foreignColumns: [models.id, models.agentId],
    }).onDelete("restrict"),
    index(`${name}_timeline_idx`).on(t.sessionId, t.occurredAt, t.id),
    index(`${name}_turn_idx`).on(t.turnId, t.sessionId),
    index(`${name}_agent_time_idx`).on(t.agentId, t.occurredAt),
    index(`${name}_time_idx`).on(t.occurredAt),
  ];
}
