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
import { GeminiIndex } from "./ingestion/gemini.ts";
import { GrokIndex } from "./ingestion/grok.ts";
import { LegacyFacts } from "./ingestion/legacy-facts.ts";
import { discover, fileIssue } from "./ingestion/files.ts";
import {
  identity,
  inspect,
  invalidMarker,
  rejectedEvents,
  scan,
  version,
  type Input,
} from "./ingestion/input.ts";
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
      return { sources: sources.length, ...totals, ...rejectedEvents(diagnostics), diagnostics };
    } catch {
      throw new HttpException(500, "Could not import session history", "IMPORT_FAILED");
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
      } catch (error) {
        report(fileIssue(error));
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
    for await (const path of discover(root, source.agentId, report)) {
      try {
        inputs.push(
          await inspect(
            source,
            path,
            fresh ? undefined : this.repository.checkpoint(source.id, path),
          ),
        );
      } catch (error) {
        report(fileIssue(error));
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
    if ("observe" in index) {
      for (const input of inputs) {
        for (const value of input.observations) index.observe?.(input.path, value);
      }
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
    const oldDiagnostics = previous?.diagnostics ?? {};
    const oldRejections = rejectedEvents(oldDiagnostics);
    const retained = previous?.resume?.rejectedPrefix ?? oldRejections;
    const appendOffset = input.append ? previous!.byteOffset : 0n;
    const priorRejections = {
      UNSUPPORTED_RECORD: retained.skippedEvents,
      INVALID_LINE: retained.failedEvents,
    };
    const diagnostics: Diagnostics = {};
    const recordDiagnostic = (code: Diagnostic, offset?: bigint) => {
      diagnostics[code] = (diagnostics[code] ?? 0) + 1;
      if (code === "UNSUPPORTED_RECORD" || code === "INVALID_LINE") {
        if (input.unchanged) return;
        if (offset !== undefined && offset < appendOffset && priorRejections[code] > 0) {
          priorRejections[code]--;
          return;
        }
      }
      report(code);
    };
    if (index instanceof GeminiIndex) {
      if (input.unchanged) return { sessions: 0, events: 0 };
      const records = await index.read(source, path, input.snapshotId!, recordDiagnostic);
      if (stage) {
        records.forEach(stage.append);
        stage.finish({});
        return { sessions: 0, events: 0 };
      }
      const now = Date.now();
      try {
        return this.repository.commit(
          source,
          records,
          {
            agentSourceId: source.id,
            filePath: path,
            filePathKey: path,
            fileIdentity: input.snapshotId,
            generation: (previous?.generation ?? 0n) + 1n,
            byteOffset: 0n,
            fileSize: info.size,
            lastModifiedAt: Number(info.mtimeMs),
            parserVersion: version,
            lastAttemptAt: now,
            lastSyncedAt: now,
            diagnostics,
          },
          previous,
          recordDiagnostic,
          {},
        );
      } catch {
        report("WRITE_FAILED");
        return null;
      }
    }
    if (index instanceof GrokIndex) {
      if (input.unchanged) return { sessions: 0, events: 0 };
      await index.loadSummary(source, path);
    }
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
    const replay = parser.replay;
    if (
      input.unchanged &&
      !replay &&
      !(changed && previous!.resume!.prefix < input.observations.length)
    ) {
      return { sessions: 0, events: 0 };
    }
    // Older checkpoints did not separate rejected records before and after a deferred cursor.
    const hasUntrackedTail =
      resume &&
      !resume.rejectedPrefix &&
      previous!.byteOffset < previous!.fileSize &&
      (resume.prefix < resume.observations.length || oldDiagnostics.FORK_DEFERRED) &&
      (oldRejections.skippedEvents || oldRejections.failedEvents);
    if (replay || hasUntrackedTail) {
      resume = null;
      let reading = false;
      parser = index.parser(path, (code) => {
        if (reading && !replay) recordDiagnostic(code);
      });
      reading = true;
    }
    const from = resume ? previous!.byteOffset : 0n;
    const rejectedPrefix = resume ? { ...retained } : rejectedEvents(null);
    if (resume) {
      for (const [code, count] of Object.entries(oldDiagnostics)) {
        const key = code as Diagnostic;
        if (
          key !== "USAGE_INCOMPLETE" &&
          key !== "FORK_DEFERRED" &&
          key !== "RELATION_CONFLICT" &&
          key !== "UNSUPPORTED_RECORD" &&
          key !== "INVALID_LINE"
        )
          diagnostics[key] = (diagnostics[key] ?? 0) + count;
      }
      if (rejectedPrefix.skippedEvents)
        diagnostics.UNSUPPORTED_RECORD = rejectedPrefix.skippedEvents;
      if (rejectedPrefix.failedEvents) diagnostics.INVALID_LINE = rejectedPrefix.failedEvents;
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
      source,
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
        if (!records) {
          recordDiagnostic("UNSUPPORTED_RECORD", offset);
          if (parser.deferred === undefined) rejectedPrefix.skippedEvents++;
        } else {
          if (legacy && !(index instanceof ClaudeIndex && index.isExcluded(row)))
            legacy.observe(source.agentId, row, offset, records, parser);
          for (const record of records) batch.push(record);
        }
      },
      (bytes, offset) => {
        if (parser.deferred === undefined) {
          start = String(offset);
          boundary = invalidMarker(bytes);
          rejectedPrefix.failedEvents++;
        }
        recordDiagnostic("INVALID_LINE", offset);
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
            rejectedPrefix,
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
