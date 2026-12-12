import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt } from "./columns.ts";

export const agents = sqliteTable("agents", {
  id: text("id").primaryKey().notNull(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});
