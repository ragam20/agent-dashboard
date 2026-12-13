import { readMigrationFiles } from "drizzle-orm/migrator";
import { createDatabaseBackup } from "./backup.ts";
import { migrationDirectory } from "../config/resources.ts";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { openDatabase, type DashboardDatabase } from "./client.ts";
import { acquireInstanceLock } from "./instance-lock.ts";
import { seedDatabase } from "./seed.ts";

export class DatabaseUpgradeError extends Error {
  constructor(options: ErrorOptions) {
    super(
      "Database upgrade failed. Preserve the data directory and check its permissions, free space, and backups before restarting.",
      options,
    );
  }
}

let database: DashboardDatabase | undefined;

// The application bootstrap must acquire the instance lock before calling this.
export async function initializeDatabase(): Promise<DashboardDatabase> {
  if (database) return database;
  const db = openDatabase();
  try {
    const config = { migrationsFolder: migrationDirectory };
    const client = db.$client;
    const hasJournal = client
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
      .get();
    const latest = hasJournal
      ? client
          .prepare<[], { created_at: bigint }>(
            "SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1",
          )
          .get()
      : undefined;
    if (
      latest &&
      readMigrationFiles(config).some(
        (migration) =>
          migration.folderMillis > Number(latest.created_at) &&
          migration.sql.some((statement) =>
            /--\s*backup-before-migration\b|\bDROP\s+(?:TABLE|COLUMN)\b|^\s*DELETE\s+FROM\b/i.test(
              statement,
            ),
          ),
      )
    ) {
      await createDatabaseBackup(db);
    }
    migrate(db, config);
    seedDatabase(db);
    database = db;
    return db;
  } catch (error) {
    db.$client.close();
    throw new DatabaseUpgradeError({ cause: error });
  }
}

export function closeDatabase() {
  database?.$client.close();
  database = undefined;
}

if (import.meta.main) {
  await using _lock = await acquireInstanceLock();
  try {
    await initializeDatabase();
  } catch {
    console.error("Database upgrade failed. Check permissions, free space, and existing backups.");
    process.exitCode = 1;
  } finally {
    closeDatabase();
  }
}
