import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { devApiFile } from "./resources.ts";

export function publishDevApi(origin: string) {
  const record = JSON.stringify({ origin, pid: process.pid });
  const temporary = `${devApiFile}.${process.pid}.tmp`;
  mkdirSync(dirname(devApiFile), { recursive: true });
  writeFileSync(temporary, record, { mode: 0o600, flag: "wx" });
  renameSync(temporary, devApiFile);
  return {
    [Symbol.dispose]() {
      try {
        if (readFileSync(devApiFile, "utf8") === record) unlinkSync(devApiFile);
      } catch {
        // Vite also checks the process in case the cache survives shutdown.
      }
    },
  };
}

export function readDevApi(): string | undefined {
  try {
    const { origin, pid } = JSON.parse(readFileSync(devApiFile, "utf8"));
    if (!Number.isSafeInteger(pid) || pid <= 0 || typeof origin !== "string") return;
    process.kill(pid, 0);
    return origin;
  } catch {
    // The API may not have started yet or may have exited without cleanup.
    return;
  }
}
