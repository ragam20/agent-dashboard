import type { BigIntStats } from "node:fs";
import { stat } from "node:fs/promises";
import type { AgentSource, IngestionCheckpoint } from "../../db/index.ts";
import type { Row } from "../../types/ingestion.ts";
import { lines, openSourceFile } from "./files.ts";
import { object } from "./metadata.ts";
import { marker, project, type Observation } from "./resume.ts";

export const version = 6n;
export type Input = {
  path: string;
  info: BigIntStats;
  previous?: IngestionCheckpoint;
  unchanged: boolean;
  resume: boolean;
  observations: Observation[];
};
export const identity = (info: BigIntStats) => [info.dev, info.ino, info.birthtimeNs].join(":");

function decode(bytes: Buffer | null) {
  if (!bytes) throw new Error("INVALID_LINE");
  return object(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
}

async function verifyBoundary(root: string, path: string, checkpoint: IngestionCheckpoint) {
  const resume = checkpoint.resume!;
  const end = checkpoint.byteOffset;
  const start = BigInt(resume.start);
  if (!resume.anchor || start >= end || !resume.boundary) return false;
  const { file } = await openSourceFile(path, root);
  await using handle = file;
  // A longer rewrite can leave an identical token snapshot at the old boundary.
  // Verify the first session-bearing record before reusing that session's cursor.
  const anchor = BigInt(resume.anchor.offset);
  if (anchor > start) return false;
  for await (const line of lines(handle, anchor, end)) {
    try {
      if (marker(decode(line.bytes)) !== resume.anchor.marker) return false;
    } catch {
      return false;
    }
    break;
  }
  const newline = Buffer.alloc(1);
  if (
    start > 0n &&
    ((await handle.read(newline, 0, 1, start - 1n)).bytesRead !== 1 || newline[0] !== 10)
  )
    return false;
  if ((await handle.read(newline, 0, 1, end - 1n)).bytesRead !== 1 || newline[0] !== 10)
    return false;
  for await (const line of lines(handle, start, end)) {
    if (line.next !== end) return false;
    try {
      return marker(decode(line.bytes)) === resume.boundary;
    } catch {
      return false;
    }
  }
  return false;
}

export async function inspect(
  source: AgentSource,
  path: string,
  previous?: IngestionCheckpoint,
): Promise<Input> {
  const info = await stat(path, { bigint: true });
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
    saved.prefix <= saved.observations.length &&
    (previous.byteOffset === 0n ||
      (state?.agentId === source.agentId &&
        (state.agentId !== "codex" ||
          !state.counter ||
          state.counter.lifecycleId === state.externalSessionId)));
  const unchanged =
    compatible && info.size === previous.fileSize && String(info.mtimeNs) === saved.modified;
  const resume =
    compatible &&
    (unchanged ||
      (info.size > previous.fileSize &&
        info.mtimeNs >= BigInt(saved.modified) &&
        (await verifyBoundary(source.directoryKey, path, previous))));
  const input: Input = {
    path,
    info,
    previous,
    unchanged,
    resume,
    observations: resume ? saved.observations.slice(0, unchanged ? undefined : saved.prefix) : [],
  };
  if (!unchanged) {
    await scan(
      source.directoryKey,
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
  root: string,
  input: Input,
  start: bigint,
  visit: (row: Row, offset: bigint) => void,
  invalid: () => void,
  afterLine?: () => void,
) {
  const { path, info } = input;
  const { file } = await openSourceFile(path, root);
  await using handle = file;
  const verify = async () => {
    const current = await handle.stat({ bigint: true });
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
      invalid();
    }
    afterLine?.();
    offset = line.next;
  }
  await verify();
  return offset;
}
