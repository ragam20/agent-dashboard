import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, timestamp } from "./columns.ts";

export const agents = sqliteTable("agents", {
  id: text("id").primaryKey().notNull(),
  name: text("name").notNull(),
  profileDisabledAt: timestamp("profile_disabled_at"),
  createdAt: createdAt(),
});
