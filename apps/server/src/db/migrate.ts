import { findPackageJSON } from "node:module";
import { dirname, join } from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDatabase, type DashboardDatabase } from "./client.ts";
import { acquireInstanceLock } from "./instance-lock.ts";
import { seedDatabase } from "./seed.ts";

let database: DashboardDatabase | undefined;

// The application bootstrap must acquire the instance lock before calling this.
export function initializeDatabase(): DashboardDatabase {
  if (database) return database;
  const manifest = findPackageJSON(import.meta.url);
  if (!manifest) throw new Error("Server package directory unavailable");
  const db = openDatabase();
  try {
    migrate(db, { migrationsFolder: join(dirname(manifest), "drizzle") });
    seedDatabase(db);
    database = db;
    return db;
  } catch (error) {
    db.$client.close();
    throw error;
  }
}

export function closeDatabase() {
  database?.$client.close();
  database = undefined;
}

if (import.meta.main) {
  await using _lock = await acquireInstanceLock();
  initializeDatabase();
  closeDatabase();
}
