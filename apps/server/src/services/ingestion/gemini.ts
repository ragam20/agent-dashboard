import { lstatSync, type BigIntStats } from "node:fs";
import { basename } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AgentSource } from "../../db/index.ts";
import type { ParsedRecord, Report, Usage } from "../../types/ingestion.ts";
import { openSourceFile, verifySourceLink, verifySourcePath } from "./files.ts";
import { identifier, sameUsage } from "./metadata.ts";

// The CLI stores GeneratorMetadata as protobuf. Decode only the metadata fields we use,
// skipping opaque fields (including prompts) without converting them to strings.
function message(bytes?: Uint8Array) {
  const fields = new Map<number, (Uint8Array | bigint)[]>();
  let pos = 0;
  function integer() {
    let result = 0n;
    for (let shift = 0n; shift < 64n && bytes && pos < bytes.length; shift += 7n) {
      const b = bytes[pos++];
      result |= BigInt(b & 127) << shift;
      if (!(b & 128)) return result;
    }
    throw new Error("Invalid varint");
  }
  while (bytes && pos < bytes.length) {
    const tag = Number(integer());
    if (tag < 8 || tag > 0xffffffff) throw new Error("Invalid tag");
    const wire = tag & 7;
    const id = tag >>> 3;
    const values = fields.get(id) ?? [];
    if (wire === 0) values.push(integer());
    else if (wire === 2) {
      const length = Number(integer());
      values.push(bytes.subarray(pos, pos + length));
      pos += length;
    } else if (wire === 1 || wire === 5) pos += wire === 1 ? 8 : 4;
    else throw new Error("Invalid wire type");
    if (pos > bytes.length) throw new Error("Truncated field");
    fields.set(id, values);
  }
  const data = (id: number) => {
    const value = fields.get(id)?.[0];
    return value instanceof Uint8Array ? value : undefined;
  };
  return {
    data,
    repeated: (id: number) => (fields.get(id) ?? []).filter((v) => v instanceof Uint8Array),
    text: (id: number) => new TextDecoder().decode(data(id)),
    number(id: number) {
      const value = fields.get(id)?.[0];
      if (typeof value !== "bigint") return;
      if (value > 9223372036854775807n) throw new Error("Counter overflow");
      return value;
    },
  };
}

function timestamp(bytes?: Uint8Array) {
  const time = message(bytes);
  const ms = Number(time.number(1)) * 1000 + Number((time.number(2) ?? 0n) / 1000000n);
  return ms > 0 && Number.isFinite(new Date(ms).getTime()) ? ms : null;
}

function counters(data: Uint8Array) {
  const fields = message(data);
  const present = [2, 3, 4, 5, 9, 10].some((field) => fields.number(field) !== undefined);
  const reasoningTokens = fields.number(9) ?? 0n;
  const outputTokens = fields.number(3) ?? reasoningTokens + (fields.number(10) ?? 0n);
  if (reasoningTokens > outputTokens || outputTokens > 9223372036854775807n)
    throw new Error("Invalid output");
  const usage: Usage = {
    inputTokens: fields.number(2) ?? 0n,
    outputTokens,
    cacheWriteTokens: fields.number(4) ?? 0n,
    cacheReadTokens: fields.number(5) ?? 0n,
    reasoningTokens,
  };
  const id =
    identifier(fields.text(11)) ?? identifier(fields.text(12)) ?? identifier(fields.text(7));
  return { id, usage: present ? usage : undefined };
}

function rows(
  db: DatabaseSync,
  sql: string,
  report: Report,
  read: (data: Uint8Array, idx: number, type?: number) => void,
) {
  for (const { data, idx, step_type } of db.prepare(sql).iterate()) {
    try {
      if (!(data instanceof Uint8Array) || typeof idx !== "number" || idx < 0)
        throw new Error("Invalid metadata");
      read(data, idx, typeof step_type === "number" ? step_type : undefined);
    } catch {
      report("INVALID_LINE");
    }
  }
}

function conversation(db: DatabaseSync, externalSessionId: string, report: Report) {
  const records: ParsedRecord[] = [];
  const tables = new Set(
    db
      .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
      .all()
      .map((r) => r.name),
  );
  if (!tables.has("gen_metadata")) return records;
  const session: ParsedRecord["session"] = { externalSessionId };
  let created: number | null = null;
  if (tables.has("trajectory_metadata_blob")) {
    rows(db, "SELECT 0 AS idx, data FROM trajectory_metadata_blob LIMIT 1", report, (data) => {
      const trajectory = message(data);
      created = timestamp(trajectory.data(2));
      const uri = message(trajectory.data(1)).text(1);
      if (uri.startsWith("file:///") && uri.length < 4096) {
        const path = fileURLToPath(uri);
        if (!/\p{Cc}/u.test(path)) session.workingDirectory = path;
      }
    });
  }
  if (created !== null)
    records.push({
      session,
      activity: { type: "session_started", occurredAt: created },
      eventKey: JSON.stringify(["start", externalSessionId]),
      offset: 0n,
    });
  // Newer CLI builds date model responses in steps instead of gen_metadata.
  type Step = {
    idx: number;
    at: number | null;
    turn?: ParsedRecord["turn"];
    id?: string;
    usage?: Usage;
    model?: string;
  };
  const byResponse = new Map<string, Step>();
  const byGeneration = new Map<number, Step>();
  if (tables.has("steps")) {
    const stepType = db
      .prepare("PRAGMA table_info(steps)")
      .all()
      .some((c) => c.name === "step_type")
      ? "step_type"
      : "NULL";
    rows(
      db,
      `SELECT idx, metadata AS data, ${stepType} AS step_type FROM steps WHERE metadata IS NOT NULL ORDER BY idx`,
      report,
      (data, idx, type) => {
        const step = message(data);
        const lineage = message(step.data(20));
        const owner = identifier(lineage.text(4));
        if (owner && owner !== externalSessionId) return;
        const at = timestamp(step.data(8)) ?? timestamp(step.data(1));
        const execution = identifier(step.text(12));
        const turn = execution ? { key: execution, started: false } : undefined;
        const eventKey = JSON.stringify(["step", externalSessionId, idx]);
        const offset = BigInt(idx);
        // USER_INPUT, FINISH and ERROR_MESSAGE are explicit execution boundaries.
        if (turn && (type === 14 || type === 2 || type === 17)) {
          records.push({
            session,
            offset,
            eventKey,
            turn: {
              ...turn,
              started: type === 14,
              outcome: type === 2 ? "completed" : type === 17 ? "failed" : undefined,
            },
            activity: {
              type: type === 14 ? "turn_started" : type === 2 ? "turn_completed" : "turn_failed",
              occurredAt: at,
            },
          });
        } else if (step.data(4)) {
          const call = message(step.data(4));
          const toolName = identifier(call.text(2));
          if (toolName)
            records.push({
              session,
              offset,
              eventKey,
              turn,
              activity: {
                type: "tool_called",
                occurredAt: at,
                toolName,
                toolCallId: identifier(call.text(1)),
              },
            });
        }
        const raw = step.data(9);
        const info = message(step.data(24));
        const model = identifier(info.text(12)) ?? identifier(info.text(8));
        const detail: Step = { idx, at, turn, model, ...(raw ? counters(raw) : {}) };
        if (detail.id) byResponse.set(detail.id, detail);
        const generation = lineage.number(3);
        if (generation != null && (type === 15 || !byGeneration.has(Number(generation))))
          byGeneration.set(Number(generation), detail);
      },
    );
  }
  const seen = new Set<string>();
  rows(db, "SELECT idx, data FROM gen_metadata ORDER BY idx", report, (data, idx) => {
    const chat = message(message(data).data(1));
    const model = identifier(chat.text(19)) ?? chat.text(21).match(/^[\w .()+/-]{1,160}$/)?.[0];
    const generated = timestamp(message(chat.data(9)).data(4));
    const primary = chat.data(4);
    const attempts = [primary, ...chat.repeated(17).map((retry) => message(retry).data(2))];
    let mirror = primary;
    for (const [attempt, bytes] of attempts.entries()) {
      if (!bytes) continue;
      // retry_infos can also contain a copy of the successful generation.
      if (attempt && mirror && Buffer.compare(mirror, bytes) === 0) {
        mirror = undefined;
        continue;
      }
      const { id, usage } = counters(bytes);
      if (!usage) {
        report("USAGE_INCOMPLETE");
        continue;
      }
      const step = (id && byResponse.get(id)) || byGeneration.get(idx);
      const response = id ?? (step?.usage && sameUsage(usage, step.usage) ? step.id : undefined);
      const key = JSON.stringify(
        response ? ["response", response] : ["generation", externalSessionId, idx, attempt],
      );
      if (seen.has(key)) continue;
      seen.add(key);
      const occurredAt = generated ?? step?.at ?? created;
      records.push({
        session,
        turn: step?.turn,
        activity: { type: "model_activity", model: model ?? step?.model, occurredAt },
        offset: BigInt(step?.idx ?? idx),
        eventKey: key,
        usageKey: key,
        usage,
      });
    }
  });
  // Some checkpoint calls appear only in steps. A response ID distinguishes these
  // from copies of a generation, even when several steps share its index.
  for (const [id, step] of byResponse) {
    const key = JSON.stringify(["response", id]);
    if (!step.usage || seen.has(key)) continue;
    records.push({
      session,
      turn: step.turn,
      activity: { type: "model_activity", model: step.model, occurredAt: step.at ?? created },
      offset: BigInt(step.idx),
      eventKey: key,
      usageKey: key,
      usage: step.usage,
    });
  }
  return records;
}

// A commit may change only the write-ahead log while an agy session is open.
export function snapshot(path: string, info: BigIntStats) {
  const signature = (s: BigIntStats) => [s.dev, s.ino, s.birthtimeNs, s.size, s.mtimeNs].join(":");
  const sidecar = (suffix: string) => {
    const stat = lstatSync(path + suffix, { bigint: true, throwIfNoEntry: false });
    if (stat) {
      verifySourceLink(stat);
      if (!stat.isFile()) throw new Error("Invalid SQLite sidecar");
    }
    return stat;
  };
  const wal = sidecar("-wal");
  const shm = sidecar("-shm");
  if ((wal?.size && !shm) || sidecar("-journal")?.size) throw new Error("Database busy");
  return { identity: signature(info) + "/" + (wal ? signature(wal) : ""), live: !!wal?.size };
}

export class GeminiIndex {
  async read(source: AgentSource, path: string, expected: string, report: Report) {
    const session = identifier(basename(path, ".db"));
    if (!session) throw new Error("Invalid session ID");
    const { file, info } = await openSourceFile(path, source);
    await using handle = file;
    const current = snapshot(path, info);
    if (current.identity !== expected) throw new Error("Database changed");
    // Avoid creating WAL or SHM files alongside closed conversations.
    const uri = pathToFileURL(path);
    if (!current.live) uri.searchParams.set("immutable", "1");
    using db = new DatabaseSync(uri.href, { readOnly: true });
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN");
    const records = conversation(db, session, report);
    db.exec("COMMIT");
    await verifySourcePath(path, source);
    if (snapshot(path, await handle.stat({ bigint: true })).identity !== expected)
      throw new Error("Database changed");
    return records;
  }
}
