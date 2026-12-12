import type { Diagnostics } from "../../types/ingestion.ts";
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { agents } from "./agents.ts";
import { allowed, createdAt, errorCode, timestamp, updatedAt, uuid } from "./columns.ts";

const discoveryTypes = ["automatic", "manual"] as const;

export const agentSources = sqliteTable(
  "agent_sources",
  {
    id: uuid(),
    agentId: text("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "restrict" }),
    directory: text("directory").notNull(),
    directoryKey: text("directory_key").notNull(),
    discoveryType: text("discovery_type", { enum: discoveryTypes }).notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    current: integer("current", { mode: "boolean" }).notNull().default(true),
    importedSessions: integer("imported_sessions").notNull().default(0),
    importedEvents: integer("imported_events").notNull().default(0),
    diagnostics: text("diagnostics", { mode: "json" }).$type<Diagnostics>(),
    lastAttemptAt: timestamp("last_attempt_at"),
    lastSyncedAt: timestamp("last_synced_at"),
    lastErrorCode: errorCode("last_error_code"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("agent_sources_directory_uq").on(t.agentId, t.directoryKey),
    allowed(t.discoveryType, discoveryTypes),
    check("enabled_boolean", sql`${t.enabled} IN (0, 1)`),
  ],
);
