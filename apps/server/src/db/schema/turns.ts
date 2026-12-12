import { sql } from "drizzle-orm";
import { check, index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { allowed, createdAt, timestamp, updatedAt, uuid } from "./columns.ts";
import { sessions } from "./sessions.ts";

const outcomes = ["completed", "failed", "cancelled"] as const;

export const turns = sqliteTable(
  "turns",
  {
    id: uuid(),
    sessionId: text("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    turnKey: text("turn_key").notNull(),
    externalTurnId: text("external_turn_id"),
    startedAt: timestamp("started_at"),
    endedAt: timestamp("ended_at"),
    outcome: text("outcome", { enum: outcomes }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("turns_key_uq").on(t.sessionId, t.turnKey),
    uniqueIndex("turns_id_session_uq").on(t.id, t.sessionId),
    index("turns_history_idx").on(t.sessionId, t.startedAt, t.id),
    allowed(t.outcome, outcomes),
    check("turns_time_order", sql`${t.endedAt} >= ${t.startedAt}`),
  ],
);
