import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, updatedAt, uuid } from "./columns.ts";

export const projects = sqliteTable(
  "projects",
  {
    id: uuid(),
    name: text("name").notNull(),
    workingDirectory: text("working_directory").notNull(),
    directoryKey: text("directory_key").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("projects_directory_uq").on(t.directoryKey)],
);
