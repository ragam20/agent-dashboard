import { basename, dirname, join } from "node:path";
import type { AgentSource } from "../../db/index.ts";
import type {
  ParsedRecord,
  Parser,
  ParserState,
  Report,
  Row,
  Usage,
} from "../../types/ingestion.ts";
import { openSourceFile } from "./files.ts";
import { identifier, metadata, object, tokens } from "./metadata.ts";

function usage(row: Row): Usage | undefined {
  const total = tokens(row.inputTokens);
  const outputTokens = tokens(row.outputTokens);
  const cacheReadTokens = tokens(row.cachedReadTokens);
  const cacheWriteTokens = tokens(row.cacheCreationTokens);
  const reasoningTokens = tokens(row.reasoningTokens);
  if (total === null && outputTokens === null) return;
  // Grok includes both cache categories in input and reasoning in output.
  const inputTokens =
    total === null ? null : total - (cacheReadTokens ?? 0n) - (cacheWriteTokens ?? 0n);
  if (
    (inputTokens !== null && inputTokens < 0n) ||
    (reasoningTokens !== null && (outputTokens === null || reasoningTokens > outputTokens))
  )
    throw new Error("INVALID_LINE");
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}

export class GrokIndex {
  private cwd?: string;
  private model?: string;

  async loadSummary(source: AgentSource, path: string) {
    this.model = undefined;
    this.cwd = undefined;
    try {
      const { file, info } = await openSourceFile(join(dirname(path), "summary.json"), source);
      await using handle = file;
      if (info.size <= 1024 * 1024) {
        const summary = object(JSON.parse(await handle.readFile("utf8")));
        this.model = identifier(summary.current_model_id);
        const cwd = (summary.info as Row | undefined)?.cwd;
        if (typeof cwd === "string") this.cwd = cwd;
      }
    } catch {
      // A session can receive updates before its optional summary exists.
    }
    if (!this.cwd) {
      try {
        this.cwd = decodeURIComponent(basename(dirname(dirname(path))));
      } catch {
        // Invalid encoded workspaces stay unassigned.
      }
    }
  }

  parser(path: string, report: Report, state?: ParserState | null): Parser {
    const cwd = this.cwd;
    const model = this.model;
    const parentId = identifier(basename(dirname(path)));
    return {
      state: state ?? null,
      cursor: () => ({ agentId: "grok" }),
      parse(row, offset) {
        const params = object(row.params);
        const update = object(params.update);
        const meta = object(params._meta ?? {});
        const externalSessionId = identifier(params.sessionId) ?? parentId;
        if (!externalSessionId) return;
        const kind = update.sessionUpdate;
        const event =
          identifier(meta.eventId) ?? JSON.stringify([externalSessionId, String(offset)]);
        const at =
          typeof meta.agentTimestampMs === "number"
            ? meta.agentTimestampMs
            : typeof row.timestamp === "number"
              ? row.timestamp * 1000
              : Date.parse(String(row.timestamp));
        const stamp =
          Number.isFinite(new Date(at).getTime()) && at > 0
            ? new Date(at).toISOString()
            : undefined;
        const start = kind === "turn_started" || kind === "user_message_chunk";
        const prompt = identifier(update.promptId) ?? identifier(meta.promptId);
        const prior =
          this.state?.externalSessionId === externalSessionId ? this.state.turnKey : undefined;
        const turnKey = prompt ?? prior ?? (start || kind === "turn_completed" ? event : undefined);
        const context: ParserState = {
          version: 1,
          agentId: "grok",
          externalSessionId,
          turnKey,
          modelIdentifier: identifier(update.modelId) ?? model,
        };
        this.state = context;
        const make = (type: ParsedRecord["activity"]["type"], key = event) =>
          metadata(context, { timestamp: stamp }, type, offset, JSON.stringify([type, key]), cwd);
        if (start) return [make("turn_started", JSON.stringify([externalSessionId, turnKey]))];
        if (kind === "tool_call" || kind === "tool_call_update") {
          const tool = identifier(update.toolCallId);
          if (!tool) return [];
          const ended = update.status === "completed" || update.status === "failed";
          if (kind === "tool_call_update" && !ended) return [];
          const record = make(
            kind === "tool_call" ? "tool_called" : "tool_result",
            JSON.stringify([externalSessionId, tool]),
          );
          record.activity.toolCallId = tool;
          record.activity.toolName = identifier(update.kind);
          if (ended) record.activity.status = update.status === "failed" ? "failure" : "success";
          return [record];
        }
        if (kind !== "turn_completed") return [];
        this.state = { ...context, turnKey: undefined };
        const cancelled = update.stopReason === "cancelled";
        const failed = !!update.errorKind || update.stopReason === "error";
        const end = make(cancelled ? "turn_cancelled" : failed ? "turn_failed" : "turn_completed");
        end.turn!.outcome = cancelled ? "cancelled" : failed ? "failed" : "completed";
        if (!update.usage) return [end];
        const raw = object(update.usage);
        const models = Object.entries(object(raw.modelUsage ?? {}));
        const entries: [string | undefined, unknown][] = models.length
          ? models
          : [[context.modelIdentifier, raw]];
        const records = [end];
        for (const [name, value] of entries) {
          const counters = usage(object(value));
          if (!counters) {
            report("USAGE_INCOMPLETE");
            continue;
          }
          const modelId = identifier(name);
          const key = JSON.stringify(["usage", event, models.length ? modelId : null]);
          const record = make("model_activity", key);
          record.activity.model = modelId;
          record.usage = counters;
          record.usageKey = key;
          records.push(record);
        }
        return records;
      },
    };
  }
}
