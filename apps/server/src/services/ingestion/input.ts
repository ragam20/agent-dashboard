import { createHash } from "node:crypto";
import type { BigIntStats } from "node:fs";
import { stat, type FileHandle } from "node:fs/promises";
import type { AgentSource, IngestionCheckpoint } from "../../db/index.ts";
import type { Diagnostics, Row } from "../../types/ingestion.ts";
import { lines, openSourceFile, verifySourceLink, verifySourcePath } from "./files.ts";
import { snapshot } from "./gemini.ts";
import { object } from "./metadata.ts";
import { matchesMarker, project, type Observation } from "./resume.ts";

export const version = 6n;
export type Input = {
  path: string;
  info: BigIntStats;
  snapshotId?: string;
  previous?: IngestionCheckpoint;
  unchanged: boolean;
  resume: boolean;
  append: boolean;
  observations: Observation[];
};
export const identity = (info: BigIntStats) => [info.dev, info.ino, info.birthtimeNs].join(":");

export function rejectedEvents(diagnostics: Diagnostics | null) {
  const count = (value = 0) => (Number.isSafeInteger(value) && value >= 0 ? value : 0);
  return {
    skippedEvents: count(diagnostics?.UNSUPPORTED_RECORD),
    failedEvents: count(diagnostics?.INVALID_LINE),
  };
}

function decode(bytes: Buffer | null) {
  if (!bytes) throw new Error("INVALID_LINE");
  return object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
}

export function invalidMarker(bytes: Buffer | null) {
  return "invalid:" + (bytes ? createHash("sha256").update(bytes).digest("hex") : "oversized");
}

async function verifyBoundary(handle: FileHandle, checkpoint: IngestionCheckpoint) {
  const resume = checkpoint.resume!;
  const end = checkpoint.byteOffset;
  const start = BigInt(resume.start);
  if (start >= end) return;
  // A longer rewrite can leave an identical token snapshot at the old boundary.
  // Verify the first session-bearing record before reusing that session's cursor.
  if (resume.anchor) {
    const anchor = BigInt(resume.anchor.offset);
    if (anchor > start) return;
    for await (const line of lines(handle, anchor, end)) {
      try {
        if (!matchesMarker(decode(line.bytes), resume.anchor.marker)) return;
      } catch {
        return;
      }
      break;
    }
  }
  const newline = Buffer.alloc(1);
  if (
    start > 0n &&
    ((await handle.read(newline, 0, 1, start - 1n)).bytesRead !== 1 || newline[0] !== 10)
  )
    return;
  if ((await handle.read(newline, 0, 1, end - 1n)).bytesRead !== 1 || newline[0] !== 10) return;
  // Older checkpoints marked a rejected boundary without recording its contents. Replay the
  // file in this case and use the retained prefix counts when reporting rejections.
  if (!resume.boundary) return "legacy";
  for await (const line of lines(handle, start, end)) {
    if (line.next !== end) return;
    try {
      const matched = resume.boundary.startsWith("invalid:")
        ? invalidMarker(line.bytes) === resume.boundary
        : matchesMarker(decode(line.bytes), resume.boundary);
      if (matched) return "verified";
    } catch {
      return;
    }
  }
}

export async function inspect(
  source: AgentSource,
  path: string,
  previous?: IngestionCheckpoint,
): Promise<Input> {
  const { file, info } = await openSourceFile(path, source);
  await using handle = file;
  if (source.agentId === "gemini") {
    const snapshotId = snapshot(path, info).identity;
    return {
      path,
      info,
      previous,
      snapshotId,
      observations: [],
      append: false,
      resume: false,
      unchanged: previous?.parserVersion === version && previous.fileIdentity === snapshotId,
    };
  }
  const saved = previous?.resume;
  const state = previous?.parserState;
  const cursor = saved?.cursor;
  const compatible =
    !!previous &&
    !!saved &&
    previous.parserVersion === version &&
    previous.fileIdentity === identity(info) &&
    cursor?.agentId === source.agentId &&
    (cursor.agentId !== "codex" ||
      state?.agentId !== "codex" ||
      !state.turnKey ||
      !state.counter ||
      state.counter.nextOrdinal === (new Map(cursor.ordinals).get(state.turnKey) ?? "0")) &&
    saved.prefix <= saved.observations.length;
  const unchanged =
    compatible && info.size === previous.fileSize && String(info.mtimeNs) === saved.modified;
  const canAppend =
    previous?.byteOffset === 0n ||
    (state?.agentId === source.agentId &&
      (state.agentId !== "codex" ||
        !state.counter ||
        state.counter.lifecycleId === state.externalSessionId));
  const append =
    compatible &&
    info.size > previous.fileSize &&
    info.mtimeNs >= BigInt(saved.modified) &&
    (await verifyBoundary(handle, previous));
  if (append) verifySourceLink(await handle.stat({ bigint: true }));
  const resume = unchanged || (!!saved?.anchor && canAppend && append === "verified");
  const input: Input = {
    path,
    info,
    previous,
    unchanged,
    resume,
    append: !!append,
    observations: resume ? saved.observations.slice(0, unchanged ? undefined : saved.prefix) : [],
  };
  if (!unchanged) {
    await scan(
      source,
      input,
      resume ? previous!.byteOffset : 0n,
      (row) => {
        const value = project(source.agentId, row);
        if (value) input.observations.push(value);
      },
      () => {},
    );
  }
  return input;
}

export async function scan(
  source: AgentSource,
  input: Input,
  start: bigint,
  visit: (row: Row, offset: bigint) => void,
  invalid: (bytes: Buffer | null, offset: bigint) => void,
  afterLine?: () => void,
) {
  const { path, info } = input;
  const { file } = await openSourceFile(path, source);
  await using handle = file;
  const verify = async () => {
    const current = await handle.stat({ bigint: true });
    verifySourceLink(current);
    if (
      identity(current) !== identity(info) ||
      current.size < info.size ||
      (current.size === info.size && current.mtimeNs !== info.mtimeNs)
    )
      throw new Error("FILE_UNAVAILABLE");
  };
  await verify();
  let offset = start;
  for await (const line of lines(handle, start, info.size)) {
    try {
      visit(decode(line.bytes), line.offset);
    } catch {
      invalid(line.bytes, line.offset);
    }
    afterLine?.();
    offset = line.next;
  }
  await verify();
  await verifySourcePath(path, source);
  const current = await stat(path, { bigint: true });
  verifySourceLink(current);
  if (identity(current) !== identity(info)) throw new Error("FILE_UNAVAILABLE");
  return offset;
}
