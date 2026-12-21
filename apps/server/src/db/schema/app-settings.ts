import { sql } from "drizzle-orm";
import { check, integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { createdAt, timestamp, updatedAt } from "./columns.ts";

export const appSettings = sqliteTable(
  "app_settings",
  {
    id: integer("id").$type<1n>().primaryKey().notNull(),
    autoEnableSources: integer("auto_enable_sources", { mode: "boolean" }).notNull().default(true),
    historyImportPending: integer("history_import_pending", { mode: "boolean" })
      .notNull()
      .default(false),
    onboardingCompletedAt: timestamp("onboarding_completed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("app_settings_singleton", sql`${t.id} = 1`)],
);
