import { index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { agents } from "./agents.ts";
import { timestamp } from "./columns.ts";

export const excludedSessions = sqliteTable(
  "excluded_sessions",
  {
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    externalSessionId: text("external_session_id").notNull(),
    rootExternalSessionId: text("root_external_session_id").notNull(),
    parentExternalSessionId: text("parent_external_session_id"),
    excludedAt: timestamp("excluded_at").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.agentId, t.externalSessionId] }),
    index("excluded_sessions_root_idx").on(t.agentId, t.rootExternalSessionId),
    index("excluded_sessions_parent_idx").on(t.agentId, t.parentExternalSessionId),
  ],
);
