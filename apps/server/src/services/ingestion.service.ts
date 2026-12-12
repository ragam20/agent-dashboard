import { realpath } from "node:fs/promises";
import { HttpException } from "../exceptions/http.exception.ts";
import type { AgentSource } from "../db/index.ts";
import type { IngestionRepository } from "../repositories/ingestion.repository.ts";
import type {
  Diagnostic,
  Diagnostics,
  ParsedRecord,
  Report,
  Reconciliation,
} from "../types/ingestion.ts";
import { adapters, type SourceIndex } from "./ingestion/adapters.ts";
import { ClaudeIndex, owner } from "./ingestion/claude.ts";
import { CodexIndex } from "./ingestion/codex.ts";
import { LegacyFacts } from "./ingestion/legacy-facts.ts";
import { discover } from "./ingestion/files.ts";
import { identity, inspect, scan, version, type Input } from "./ingestion/input.ts";
import { marker, project } from "./ingestion/resume.ts";

const failures = new Set<Diagnostic>([
  "OUTSIDE_SOURCE",
  "SOURCE_UNAVAILABLE",
  "FILE_UNAVAILABLE",
  "WRITE_FAILED",
  "UNSUPPORTED_AGENT",
  "SOURCE_CHANGED",
]);

export class IngestionService {
  readonly repository: IngestionRepository;
  syncing?: string;
  constructor(repository: IngestionRepository) {
    this.repository = repository;
  }

  async run(only?: Set<string>) {
    const diagnostics: Diagnostics = {};
    const totals = { files: 0, sessions: 0, events: 0, failures: 0 };
    try {
      const sources = this.repository
        .activeSources()
        .filter((source) => !only || only.has(source.id));
      for (const source of sources) {
        this.syncing = source.id;
        let failure: Diagnostic | null = null;
        const local: Diagnostics = {};
        const report: Report = (code) => {
          diagnostics[code] = (diagnostics[code] ?? 0) + 1;
          if (failures.has(code)) {
            local[code] = (local[code] ?? 0) + 1;
            failure = code;
            totals.failures++;
          }
        };
        try {
          await this.processSource(source, report, totals);
        } catch {
          report("WRITE_FAILED");
        }
        try {
          this.repository.finish(source, failure, local);
        } catch {
          report("WRITE_FAILED");
        }
      }
      if (sources.length && totals.failures === 0) this.repository.completeImport(sources);
      return { sources: sources.length, ...totals, diagnostics };
    } catch {
      throw new HttpException(500, "IMPORT_FAILED");
    } finally {
      this.syncing = undefined;
    }
  }

  private async processSource(
    source: AgentSource,
    report: Report,
    totals: { files: number; sessions: number; events: number },
  ) {
    const prepared = await this.prepare(source, report);
    if (!prepared) return;
    const { inputs, index } = prepared;
    const changed = inputs.some((input) => !input.unchanged);
    if (
      !changed &&
      !source.lastErrorCode &&
      source.lastSyncedAt !== null &&
      source.agentId !== "codex"
    ) {
      totals.files += inputs.length;
      return;
    }
    // Resolve dependencies before advancing the file that triggered reconciliation.
    inputs.sort((a, b) => Number(b.unchanged) - Number(a.unchanged));
    const legacy = changed && this.repository.hasLegacyFacts(source.agentId);
    for (const input of inputs) {
      try {
        const result = await this.readFile(source, input, index, report, legacy, changed);
        if (result === null) continue;
        if (!result) return report("SOURCE_CHANGED");
        totals.files++;
        totals.sessions += result.sessions;
        totals.events += result.events;
      } catch {
        report("FILE_UNAVAILABLE");
      }
    }
  }

  async prepare(source: AgentSource, report: Report, replayTarget?: string) {
    const fresh = replayTarget !== undefined;
    const Adapter = adapters.get(source.agentId);
    if (!Adapter) return report("UNSUPPORTED_AGENT");
    const root = await realpath(source.directory).catch((error: NodeJS.ErrnoException) => {
      if (fresh && error.code === "ENOENT")
        throw new HttpException(404, "Source not found", "SOURCE_NOT_FOUND");
      return null;
    });
    if (!root) return report("SOURCE_UNAVAILABLE");
    if (root !== source.directoryKey) return report("OUTSIDE_SOURCE");
    const inputs: Input[] = [];
    for await (const path of discover(root, report)) {
      try {
        inputs.push(
          await inspect(
            source,
            path,
            fresh ? undefined : this.repository.checkpoint(source.id, path),
          ),
        );
      } catch {
        report("FILE_UNAVAILABLE");
      }
    }
    const index = new Adapter();
    if (index instanceof ClaudeIndex) {
      const exclusions = this.repository.exclusions(source.agentId);
      const root =
        exclusions.find((row) => row.externalSessionId === replayTarget)?.rootExternalSessionId ??
        replayTarget;
      for (const row of exclusions) {
        if (row.externalSessionId === replayTarget) continue;
        // Claude sidechains are direct children. A separately deleted child stays hidden.
        if (
          replayTarget &&
          row.parentExternalSessionId === replayTarget &&
          row.rootExternalSessionId === root &&
          row.externalSessionId !== root
        )
          continue;
        index.excluded.add(row.externalSessionId);
      }
    }
    if (index instanceof CodexIndex) {
      for (const { id, parent, turn } of this.repository.codexAncestry()) {
        const thread = index.link(id, parent ?? undefined);
        if (turn) thread.turns.add(turn);
      }
    }
    for (const input of inputs) {
      for (const value of input.observations) index.observe(input.path, value);
    }
    return { inputs, index };
  }

  async readFile(
    source: AgentSource,
    input: Input,
    index: SourceIndex,
    report: Report,
    reconcileLegacy: boolean,
    changed: boolean,
    stage?: {
      seen: Set<string>;
      deferred: Set<string>;
      append: (record: ParsedRecord, order: number) => void;
      finish: (facts: Reconciliation) => void;
    },
  ) {
    const { info, previous, path } = input;
    let resume = input.resume ? previous?.resume : null;
    const diagnostics: Diagnostics = {};
    const recordDiagnostic: Report = (code) => {
      diagnostics[code] = (diagnostics[code] ?? 0) + 1;
      report(code);
    };
    if (
      input.unchanged &&
      source.agentId === "claude-code" &&
      previous!.resume!.prefix === input.observations.length
    )
      return { sessions: 0, events: 0 };
    let parser = index.parser(
      path,
      recordDiagnostic,
      resume ? previous?.parserState : null,
      resume?.cursor,
    );
    if (parser.replay) {
      resume = null;
      parser = index.parser(path, () => {});
    } else if (
      input.unchanged &&
      !(changed && previous!.resume!.prefix < input.observations.length)
    ) {
      return { sessions: 0, events: 0 };
    }
    const from = resume ? previous!.byteOffset : 0n;
    if (resume) {
      for (const [code, count] of Object.entries(previous?.diagnostics ?? {})) {
        const key = code as Diagnostic;
        if (key !== "USAGE_INCOMPLETE" && key !== "FORK_DEFERRED" && key !== "RELATION_CONFLICT")
          diagnostics[key] = (diagnostics[key] ?? 0) + count;
      }
    }
    const batch: ParsedRecord[] = [];
    const legacy = reconcileLegacy && !from ? new LegacyFacts() : undefined;
    let start = resume?.start ?? "0";
    let boundary = resume?.boundary ?? "";
    let anchor = resume?.anchor ?? null;
    let state = parser.state;
    let prefix = resume?.prefix ?? 0;
    // Codex can fill a turn start's model from a later context in this file.
    const starts = new Map<number, ParsedRecord>();
    let order = 0;
    const end = await scan(
      source.directoryKey,
      input,
      from,
      (row, offset) => {
        if (stage && source.agentId === "claude-code") {
          const session = owner(row);
          if (session) stage.seen.add(session.id);
        }
        const records = parser.parse(row, offset);
        if (!stage && parser.deferred === undefined) {
          if (project(source.agentId, row)) prefix++;
          start = String(offset);
          boundary = marker(row);
          state = parser.state;
          if (state && !anchor) anchor = { offset: start, marker: boundary };
        }
        if (!records) recordDiagnostic("UNSUPPORTED_RECORD");
        else {
          if (legacy && !(index instanceof ClaudeIndex && index.isExcluded(row)))
            legacy.observe(source.agentId, row, offset, records, parser);
          for (const record of records) batch.push(record);
        }
      },
      () => {
        if (parser.deferred === undefined) boundary = "";
        recordDiagnostic("INVALID_LINE");
      },
      stage
        ? () => {
            for (const record of batch) {
              if (source.agentId === "codex" && record.turn?.started) starts.set(order, record);
              else stage.append(record, order);
              order++;
            }
            batch.length = 0;
          }
        : undefined,
    );
    if (stage) {
      if (diagnostics.FORK_DEFERRED && parser.state)
        stage.deferred.add(parser.state.externalSessionId);
      for (const [position, record] of starts) stage.append(record, position);
      const { inheritedTurns, conflictingRequests, relationConflicts } = parser;
      stage.finish({
        inheritedTurns,
        conflictingRequests,
        relationConflicts,
        legacy,
      });
      return { sessions: 0, events: 0 };
    }
    const deferred = parser.deferred;
    const observations = input.observations;
    if (deferred === undefined) prefix = observations.length;
    const now = Date.now();
    try {
      return this.repository.commit(
        source,
        batch,
        {
          agentSourceId: source.id,
          filePath: path,
          filePathKey: path,
          fileIdentity: identity(info),
          generation: (previous?.generation ?? 0n) + (previous && !resume ? 1n : 0n),
          byteOffset: deferred ?? end,
          fileSize: info.size,
          lastModifiedAt: Number(info.mtimeMs),
          parserVersion: version,
          parserState: state,
          resume: {
            modified: String(info.mtimeNs),
            start,
            boundary,
            anchor,
            observations,
            prefix,
            cursor: parser.cursor(),
          },
          lastAttemptAt: now,
          lastSyncedAt: now,
          diagnostics,
        },
        previous,
        recordDiagnostic,
        { ...parser, legacy },
      );
    } catch {
      report("WRITE_FAILED");
      return null;
    }
  }
}
