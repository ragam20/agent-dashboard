import { constants, type BigIntStats } from "node:fs";
import { open, opendir, realpath, stat, type FileHandle } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import type { AgentSource } from "../../db/index.ts";
import type { Diagnostic } from "../../types/ingestion.ts";

function inside(root: string, path: string) {
  const part = relative(root, path);
  return !isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep);
}

type SourceLocation = Pick<AgentSource, "directory" | "directoryKey">;
type AccessCode = "OUTSIDE_SOURCE" | "SOURCE_UNAVAILABLE" | "FILE_UNAVAILABLE";

class SourceAccessError extends Error {
  readonly code: AccessCode;

  constructor(code: AccessCode) {
    super(code);
    this.code = code;
  }
}

export function fileIssue(error: unknown): AccessCode {
  return error instanceof SourceAccessError ? error.code : "FILE_UNAVAILABLE";
}

export async function verifySourceRoot({ directory, directoryKey }: SourceLocation) {
  const actual = await realpath(directory).catch(() => {
    throw new SourceAccessError("SOURCE_UNAVAILABLE");
  });
  if (actual !== directoryKey) throw new SourceAccessError("OUTSIDE_SOURCE");
}

export function historyFile(agentId: string, path: string) {
  if (agentId === "grok") return basename(path) === "updates.jsonl";
  if (agentId === "gemini")
    return path.endsWith(".db") && basename(path) !== "conversation_summaries.db";
  return path.endsWith(".jsonl");
}

export function watchedFile(agentId: string, path: string) {
  return historyFile(agentId, agentId === "gemini" ? path.replace(/-wal$/, "") : path);
}

export async function* discover(root: string, agentId: string, report: (code: Diagnostic) => void) {
  const pending = [root];
  const seen = new Set<string>();
  while (pending.length) {
    const directory = pending.pop()!;
    try {
      if ((await realpath(directory)) !== directory) {
        report("OUTSIDE_SOURCE");
        continue;
      }
      const entries = await opendir(directory);
      for await (const entry of entries) {
        if (!entry.isSymbolicLink() && !entry.isDirectory() && !historyFile(agentId, entry.name))
          continue;
        try {
          const path = await realpath(join(directory, entry.name));
          if (!inside(root, path)) {
            report("OUTSIDE_SOURCE");
            continue;
          }
          if (seen.has(path)) continue;
          seen.add(path);
          const info = await stat(path);
          if (info.isDirectory() && path !== root) pending.push(path);
          if (info.isFile() && historyFile(agentId, path)) yield path;
        } catch {
          report("FILE_UNAVAILABLE");
        }
      }
    } catch {
      report("SOURCE_UNAVAILABLE");
    }
  }
}

export async function verifySourcePath(path: string, source: SourceLocation) {
  await verifySourceRoot(source);
  if (!inside(source.directoryKey, path) || (await realpath(path)) !== path) {
    throw new SourceAccessError("OUTSIDE_SOURCE");
  }
}

export function verifySourceLink({ nlink }: BigIntStats) {
  if (nlink > 1n) throw new SourceAccessError("OUTSIDE_SOURCE");
  if (nlink !== 1n) throw new SourceAccessError("FILE_UNAVAILABLE");
}

export async function openSourceFile(path: string, source: SourceLocation) {
  await verifySourcePath(path, source);
  const file = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  ).catch((error: NodeJS.ErrnoException) => {
    throw new SourceAccessError(error.code === "ELOOP" ? "OUTSIDE_SOURCE" : "FILE_UNAVAILABLE");
  });
  try {
    const info = await file.stat({ bigint: true });
    if (!info.isFile()) throw new SourceAccessError("FILE_UNAVAILABLE");
    verifySourceLink(info);
    // Linux can verify the descriptor's location even if a parent moved during open.
    const actual = await realpath(process.platform === "linux" ? "/proc/self/fd/" + file.fd : path);
    if (actual !== path) throw new SourceAccessError("OUTSIDE_SOURCE");
    await verifySourcePath(path, source);
    const target = await stat(path, { bigint: true });
    if (info.dev !== target.dev || info.ino !== target.ino) {
      throw new SourceAccessError("FILE_UNAVAILABLE");
    }
    verifySourceLink(target);
    return { file, info };
  } catch (error) {
    await file.close();
    throw error;
  }
}

const maxLine = 16 * 1024 * 1024;

export async function* lines(file: FileHandle, start: bigint, size: bigint) {
  if (start >= size) return;
  let position = start;
  let offset = start;
  let length = 0;
  let parts: Buffer[] = [];
  while (position < size) {
    const chunk = Buffer.allocUnsafe(Math.min(64 * 1024, Number(size - position)));
    const { bytesRead } = await file.read(chunk, 0, chunk.length, position);
    if (bytesRead === 0) throw new Error("FILE_UNAVAILABLE");
    position += BigInt(bytesRead);
    const bytes = chunk.subarray(0, bytesRead);
    let cursor = 0;
    while (cursor < bytes.length) {
      const newline = bytes.indexOf(10, cursor);
      const end = newline < 0 ? bytes.length : newline;
      length += end - cursor;
      if (length <= maxLine) parts.push(bytes.subarray(cursor, end));
      if (newline < 0) break;
      const next = offset + BigInt(length + 1);
      yield { offset, next, bytes: length <= maxLine ? Buffer.concat(parts, length) : null };
      offset = next;
      length = 0;
      parts = [];
      cursor = end + 1;
    }
  }
}
