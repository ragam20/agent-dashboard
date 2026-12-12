import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer, type Server } from "node:net";
import { canonical, resolveDatabasePaths } from "./paths.ts";

function lockAddress(): string {
  const directory = canonical(resolveDatabasePaths().dataDir);
  const digest = createHash("sha256").update(directory).digest("hex");
  const name = `agent-dashboard-${digest}`;
  if (process.platform === "linux") return `\0${name}`;
  if (process.platform === "win32") return `\\\\.\\pipe\\${name}`;
  return `/tmp/${name}.sock`;
}

export class InstanceLockError extends Error {}

export async function acquireInstanceLock(): Promise<Server> {
  const lock = createServer((socket) => socket.destroy());
  try {
    lock.listen({ path: lockAddress(), exclusive: true });
    await once(lock, "listening");
    return lock;
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
      throw new InstanceLockError("Dashboard data directory is already in use");
    }
    throw err;
  }
}
