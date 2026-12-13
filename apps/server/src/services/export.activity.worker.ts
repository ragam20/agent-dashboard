import { on } from "node:events";
import { parentPort, workerData, type MessagePort } from "node:worker_threads";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "../db/schema/index.ts";
import { ExportRepository } from "../repositories/export.repository.ts";
import type { ExportQuery } from "../types/export.dto.ts";
import { csvLiteral, serializeCsvRow } from "../utils/csv.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";
import { period } from "./dashboard/period.ts";

export type ActivityExportInput = { path: string; query: ExportQuery; now: number };
export type ActivityExportMessage =
  { rows: string[]; done: boolean } | { error: "DATABASE_BUSY" | "EXPORT_FAILED" };

async function stream(port: MessagePort, { path, query, now }: ActivityExportInput) {
  const client = new Database(path, { readonly: true, fileMustExist: true });
  try {
    // The download keeps its own WAL snapshot while the main connection continues serving requests.
    client.defaultSafeIntegers(true);
    client.pragma("temp_store = FILE");
    client.exec("BEGIN");
    const repository = new ExportRepository(drizzle(client, { schema }));
    const cursor = repository.readActivity(query, period(query, now), now);
    try {
      for await (const _ of on(port, "message")) {
        const rows: string[] = [];
        for (let index = 0; index < 128; index++) {
          const next = cursor.next();
          if (next.done) return rows;
          const [agent, session, directory, at, turn, type, tool, model, child] = next.value;
          const timestamp = csvLiteral(at === null ? null : new Date(at).toISOString());
          rows.push(
            serializeCsvRow([agent, session, directory, timestamp, turn, type, tool, model, child]),
          );
        }
        port.postMessage({ rows, done: false } satisfies ActivityExportMessage);
      }
    } finally {
      cursor.return(undefined);
    }
  } finally {
    client.close();
  }
  return [];
}

if (parentPort) {
  try {
    const rows = await stream(parentPort, workerData as ActivityExportInput);
    parentPort.postMessage({ rows, done: true } satisfies ActivityExportMessage);
  } catch (error) {
    const busy = getDatabaseErrorResponse(error)?.errorInfo.code === "DATABASE_BUSY";
    parentPort.postMessage({
      error: busy ? "DATABASE_BUSY" : "EXPORT_FAILED",
    } satisfies ActivityExportMessage);
  } finally {
    parentPort.close();
  }
}
