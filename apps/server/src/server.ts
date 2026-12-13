import { SyncService } from "./services/sync.service.ts";
import { once } from "node:events";
import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { env } from "./config/env.ts";
import { closeDatabase, initializeDatabase } from "./db/index.ts";
import { acquireInstanceLock, InstanceLockError } from "./db/instance-lock.ts";
import { BackupService } from "./services/backup.service.ts";

async function startServer() {
  await using lock = await acquireInstanceLock();
  try {
    const db = initializeDatabase();
    await using sync = new SyncService(db);
    await using backup = new BackupService(db);
    const app = createApp(db, sync, backup);
    await using server = createServer(app);
    server.listen(env.PORT, env.HOST);
    await once(server, "listening");

    sync.start();
    const host = env.HOST === "::1" ? "[::1]" : env.HOST;
    console.log(`Agent dashboard listening on http://${host}:${env.PORT}`);

    await new Promise<void>((resolve, reject) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
      server.once("error", reject);
      lock.once("error", reject);
    });
  } finally {
    closeDatabase();
  }
}

if (import.meta.main) {
  try {
    await startServer();
  } catch (err) {
    if (err instanceof InstanceLockError) {
      console.error(err.message);
    } else if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
      console.error("Dashboard HTTP port is already in use");
    } else {
      console.error("Dashboard server failed");
    }
    process.exitCode = 1;
  }
}
