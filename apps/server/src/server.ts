import { DatabaseUpgradeError } from "./db/migrate.ts";
import { SyncService } from "./services/sync.service.ts";
import { once } from "node:events";
import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { env } from "./config/env.ts";
import { closeDatabase, initializeDatabase } from "./db/index.ts";
import { acquireInstanceLock, InstanceLockError } from "./db/instance-lock.ts";
import { BackupService } from "./services/backup.service.ts";

async function startServer(signal: AbortSignal) {
  await using lock = await acquireInstanceLock();
  try {
    const db = await initializeDatabase();
    if (signal.aborted) return;
    await using sync = new SyncService(db);
    await using backup = new BackupService(db);
    const app = createApp(db, sync, backup);
    await using server = createServer(app);
    server.listen(env.PORT, env.HOST);
    await once(server, "listening");

    sync.start();
    const host = env.HOST === "::1" ? "[::1]" : env.HOST;
    console.log(`Agent dashboard listening on http://${host}:${env.PORT}${env.VITE_BASE_PATH}`);

    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) return resolve();
      signal.addEventListener("abort", () => resolve(), { once: true });
      server.once("error", reject);
      lock.once("error", reject);
    });
  } finally {
    closeDatabase();
  }
}

export async function runServer(signal?: AbortSignal) {
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await startServer(signal ? AbortSignal.any([signal, shutdown.signal]) : shutdown.signal);
  } catch (err) {
    if (err instanceof InstanceLockError || err instanceof DatabaseUpgradeError) {
      console.error(err.message);
    } else if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
      console.error("Dashboard HTTP port is already in use");
    } else {
      console.error("Dashboard server failed");
    }
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

if (import.meta.main) await runServer();
