import { closeSync, openSync, realpathSync } from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { prepareDatabasePaths } from "./paths.ts";
import * as schema from "./schema/index.ts";

export function openDatabase() {
  const paths = prepareDatabasePaths();
  // SQLite uses the database file's permissions for new WAL and SHM files.
  closeSync(openSync(paths.database, "a", 0o600));

  const client = new Database(realpathSync(paths.database));
  try {
    client.pragma("foreign_keys = ON");
    client.pragma("busy_timeout = 5000");
    if (client.pragma("journal_mode = WAL", { simple: true }) !== "wal") {
      throw new Error("Could not enable SQLite WAL mode");
    }
    client.pragma("synchronous = FULL");
    client.defaultSafeIntegers(true);
    return drizzle(client, { schema });
  } catch (error) {
    client.close();
    throw error;
  }
}

export type DashboardDatabase = ReturnType<typeof openDatabase>;
