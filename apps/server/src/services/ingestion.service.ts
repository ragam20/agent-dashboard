import { realpath } from "node:fs/promises";
import { HttpException } from "../exceptions/http.exception.ts";
import type { AgentSource } from "../db/index.ts";
import type { IngestionRepository } from "../repositories/ingestion.repository.ts";
import type {
  Adapter,
  Diagnostic,
  Diagnostics,
  ParsedRecord,
  ParserState,
} from "../types/ingestion.ts";
import { adapters, object } from "./ingestion/adapters.ts";
import { discover, lines, openSourceFile } from "./ingestion/files.ts";

const version = 1n;

export class IngestionService {
  private readonly repository: IngestionRepository;
  private running = false;

  constructor(repository: IngestionRepository) {
    this.repository = repository;
  }

  async run() {
    if (this.running) throw new HttpException(409, "Import already running");
    this.running = true;
    const diagnostics: Diagnostics = {};
    let files = 0;
    try {
      const sources = this.repository.activeSources();
      for (const source of sources) {
        let failure: Diagnostic | null = null;
        const report = (code: Diagnostic) => {
          diagnostics[code] = (diagnostics[code] ?? 0) + 1;
          if (code !== "INVALID_LINE" && code !== "UNSUPPORTED_RECORD") failure = code;
        };
        const adapter = adapters.get(source.agentId);
        const root = await realpath(source.directory).catch(() => null);
        if (!adapter) report("UNSUPPORTED_AGENT");
        else if (!root) report("SOURCE_UNAVAILABLE");
        else if (root !== source.directoryKey) report("OUTSIDE_SOURCE");
        else {
          for await (const path of discover(root, report)) {
            try {
              const saved = await this.readFile(source, path, adapter, report);
              if (saved === null) continue;
              if (!saved) {
                report("SOURCE_CHANGED");
                break;
              }
              files++;
            } catch {
              report("FILE_UNAVAILABLE");
            }
          }
        }
        this.repository.finish(source, failure);
      }
      return { sources: sources.length, files, diagnostics };
    } catch {
      throw new HttpException(500, "IMPORT_FAILED");
    } finally {
      this.running = false;
    }
  }

  private async readFile(
    source: AgentSource,
    path: string,
    adapter: Adapter,
    report: (code: Diagnostic) => void,
  ) {
    const { file, info } = await openSourceFile(path, source.directoryKey);
    await using handle = file;
    const previous = this.repository.checkpoint(source.id, path);
    const identity = info.dev + ":" + info.ino;
    const resume =
      previous &&
      previous.fileIdentity === identity &&
      previous.parserVersion === version &&
      previous.fileSize <= info.size &&
      (previous.fileSize !== info.size || previous.lastModifiedAt === Number(info.mtimeMs));
    let offset = resume ? previous.byteOffset : 0n;
    if (resume && offset === info.size) return true;
    let state: ParserState | null = resume ? previous.parserState : null;
    let invalid = resume ? previous.invalidCount : 0n;
    let skipped = resume ? previous.skippedCount : 0n;
    const batch: ParsedRecord[] = [];
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let pending = 0;
    const flush = (done: boolean) => {
      const now = Date.now();
      try {
        const saved = this.repository.commit(source, batch, {
          agentSourceId: source.id,
          filePath: path,
          filePathKey: path,
          fileIdentity: identity,
          generation: (previous?.generation ?? 0n) + (previous && !resume ? 1n : 0n),
          byteOffset: offset,
          fileSize: info.size,
          lastModifiedAt: Number(info.mtimeMs),
          parserVersion: version,
          parserState: state,
          invalidCount: invalid,
          skippedCount: skipped,
          lastAttemptAt: now,
          lastSyncedAt: done ? now : undefined,
          lastErrorCode: invalid ? "INVALID_LINE" : skipped ? "UNSUPPORTED_RECORD" : null,
        });
        batch.length = 0;
        pending = 0;
        return saved;
      } catch {
        report("WRITE_FAILED");
        return null;
      }
    };
    for await (const line of lines(handle, offset, info.size)) {
      try {
        if (!line.bytes) throw new Error("INVALID_LINE");
        const row = object(JSON.parse(decoder.decode(line.bytes)));
        const parsed = adapter(row, state, line.offset);
        if (parsed) {
          batch.push(parsed.record);
          state = parsed.state;
        } else {
          skipped++;
          report("UNSUPPORTED_RECORD");
        }
      } catch {
        invalid++;
        report("INVALID_LINE");
      }
      offset = line.next;
      if (++pending === 200) {
        const saved = flush(false);
        if (saved !== true) return saved;
      }
    }
    return flush(true);
  }
}
