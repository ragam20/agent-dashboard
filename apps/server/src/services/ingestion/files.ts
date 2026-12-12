import { constants } from "node:fs";
import { open, opendir, realpath, stat, type FileHandle } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";
import type { Diagnostic } from "../../types/ingestion.ts";

function inside(root: string, path: string) {
  const part = relative(root, path);
  return !isAbsolute(part) && part !== ".." && !part.startsWith(".." + sep);
}

export async function* discover(root: string, report: (code: Diagnostic) => void) {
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
        if (!entry.isSymbolicLink() && !entry.isDirectory() && !entry.name.endsWith(".jsonl"))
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
          if (info.isFile() && path.endsWith(".jsonl")) yield path;
        } catch {
          report("FILE_UNAVAILABLE");
        }
      }
    } catch {
      report("SOURCE_UNAVAILABLE");
    }
  }
}

export async function openSourceFile(path: string, root: string) {
  if (!inside(root, path) || (await realpath(path)) !== path) throw new Error("OUTSIDE_SOURCE");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await file.stat({ bigint: true });
    // Verify the opened descriptor before reading, including parent-directory swaps.
    const actual = await realpath(process.platform === "linux" ? "/proc/self/fd/" + file.fd : path);
    const target = await stat(actual, { bigint: true });
    if (!info.isFile() || actual !== path || info.dev !== target.dev || info.ino !== target.ino) {
      throw new Error("OUTSIDE_SOURCE");
    }
    return { file, info };
  } catch {
    await file.close();
    throw new Error("FILE_UNAVAILABLE");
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
