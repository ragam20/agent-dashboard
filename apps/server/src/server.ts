import { DatabaseUpgradeError } from "./db/migrate.ts";
import { SyncService } from "./services/sync.service.ts";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { createApp } from "./app.ts";
import { publishDevApi } from "./config/dev-api.ts";
import { env } from "./config/env.ts";
import { closeDatabase, initializeDatabase } from "./db/index.ts";
import { acquireInstanceLock, InstanceLockError } from "./db/instance-lock.ts";
import { BackupService } from "./services/backup.service.ts";

async function listen(server: Server, signal: AbortSignal) {
  for (let port = env.PORT ?? 3000; !signal.aborted; port++) {
    try {
      server.listen(port, env.HOST);
      await once(server, "listening");
      return port;
    } catch (err) {
      if (!(err instanceof Error && "code" in err && err.code === "EADDRINUSE")) throw err;
      if (env.PORT !== undefined || port === 65535) throw err;
      console.log(`Port ${port} is already in use, trying ${port + 1}...`);
    }
  }
}

async function startServer(signal: AbortSignal) {
  await using lock = await acquireInstanceLock();
  try {
    const db = await initializeDatabase();
    if (signal.aborted) return;
    await using sync = new SyncService(db);
    await using backup = new BackupService(db);
    const http = createServer(createApp(db, sync, backup));
    const port = await listen(http, signal);
    if (port === undefined) return;
    // Closing an unbound server would mask the original listen error.
    await using server = http;
    if (signal.aborted) return;

    const host = env.HOST === "::1" ? "[::1]" : env.HOST;
    const origin = `http://${host}:${port}`;
    using _devApi = env.NODE_ENV === "development" ? publishDevApi(origin) : undefined;
    sync.start();
    console.log(`✓ Agent Dashboard running at ${origin}${env.VITE_BASE_PATH}`);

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
      console.error(
        env.PORT === undefined
          ? "No available dashboard port between 3000 and 65535."
          : `Port ${env.PORT} is already in use. Choose another port or omit --port and PORT.`,
      );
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
