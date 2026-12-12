import { sql } from "drizzle-orm";
import { check, foreignKey, index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { agents } from "./agents.ts";
import { createdAt, timestamp, updatedAt, uuid } from "./columns.ts";
import { projects } from "./projects.ts";

export const sessions = sqliteTable(
  "sessions",
  {
    id: uuid(),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    externalSessionId: text("external_session_id").notNull(),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    workingDirectory: text("working_directory"),
    parentSessionId: text("parent_session_id"),
    parentExternalSessionId: text("parent_external_session_id"),
    startedAt: timestamp("started_at"),
    lastActivityAt: timestamp("last_activity_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("sessions_external_uq").on(t.agentId, t.externalSessionId),
    uniqueIndex("sessions_id_agent_uq").on(t.id, t.agentId),
    foreignKey({
      columns: [t.parentSessionId, t.agentId],
      foreignColumns: [t.id, t.agentId],
    }).onDelete("cascade"),
    check("sessions_not_own_parent", sql`${t.parentSessionId} <> ${t.id}`),
    check(
      "sessions_not_own_external_parent",
      sql`${t.parentExternalSessionId} <> ${t.externalSessionId}`,
    ),
    index("sessions_agent_activity_idx").on(t.agentId, sql`last_activity_at DESC`, t.id),
    index("sessions_activity_idx").on(sql`last_activity_at DESC`, t.id),
    index("sessions_project_activity_idx").on(t.projectId, sql`last_activity_at DESC`),
    index("sessions_parent_idx").on(t.parentSessionId, t.agentId),
    index("sessions_external_parent_idx").on(t.agentId, t.parentExternalSessionId),
  ],
);
