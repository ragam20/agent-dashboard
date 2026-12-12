import { chmod, link, mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { DashboardDatabase } from "./client.ts";

export async function createDatabaseBackup(db: DashboardDatabase): Promise<string> {
  const directory = join(dirname(db.$client.name), "backups");
  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const destination = join(directory, `dashboard-${timestamp}.sqlite`);
  const temporary = await mkdtemp(join(directory, ".snapshot-"));
  const snapshot = join(temporary, "dashboard.sqlite");
  try {
    await db.$client.backup(snapshot);
    if (process.platform !== "win32") await chmod(snapshot, 0o600);
    // Publish atomically. A name collision leaves the older backup untouched.
    await link(snapshot, destination);
    return destination;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
