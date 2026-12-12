import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { agents } from "./agents.ts";

// A conflicting request stays excluded even if one of its source files disappears.
export const usageConflicts = sqliteTable(
  "usage_conflicts",
  {
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id),
    eventKey: text("event_key").notNull(),
  },
  (t) => [primaryKey({ columns: [t.agentId, t.eventKey] })],
);
