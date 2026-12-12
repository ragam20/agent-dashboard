import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { agents } from "./agents.ts";
import { createdAt, timestamp, updatedAt, uuid } from "./columns.ts";

export const models = sqliteTable(
  "models",
  {
    id: uuid(),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    modelIdentifier: text("model_identifier").notNull(),
    displayName: text("display_name").notNull(),
    firstSeenAt: timestamp("first_seen_at"),
    lastSeenAt: timestamp("last_seen_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("models_identifier_uq").on(t.agentId, t.modelIdentifier),
    uniqueIndex("models_id_agent_uq").on(t.id, t.agentId),
  ],
);
