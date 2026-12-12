import { createHash } from "node:crypto";
import { isAbsolute } from "node:path";
import type { Adapter, ParsedRecord, ParserState, Usage } from "../../types/ingestion.ts";

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_LINE");
  return value as Record<string, unknown>;
}

function identifier(value: unknown) {
  if (typeof value === "string" && /^[a-zA-Z0-9_./:-]{1,200}$/.test(value)) return value;
}

function tokens(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? BigInt(value)
    : null;
}

function usage(value: unknown, codex: boolean): Usage | undefined {
  if (!value) return;
  const data = object(value);
  const input = tokens(data.input_tokens);
  const output = tokens(data.output_tokens);
  const read = tokens(codex ? data.cached_input_tokens : data.cache_read_input_tokens);
  const write = codex ? null : tokens(data.cache_creation_input_tokens);
  const reasoning = tokens(data.reasoning_output_tokens);
  if (input === null && output === null && read === null && write === null) return;
  if (codex && input !== null && read !== null && read > input) throw new Error("INVALID_LINE");
  return {
    inputTokens: codex && input !== null ? input - (read ?? 0n) : input,
    outputTokens: output,
    cacheReadTokens: read,
    cacheWriteTokens: write,
    reasoningTokens:
      reasoning !== null && output !== null && reasoning <= output ? reasoning : null,
  };
}

function metadata(
  state: ParserState,
  row: Record<string, unknown>,
  type: ParsedRecord["activity"]["type"],
  offset: bigint,
  key: string,
  cwd: unknown,
): ParsedRecord {
  const occurredAt = typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
  if (!Number.isFinite(occurredAt) || occurredAt < 0) throw new Error("INVALID_LINE");
  const workingDirectory =
    typeof cwd === "string" && isAbsolute(cwd) && !/\p{Cc}/u.test(cwd) && cwd.length <= 4096
      ? cwd
      : undefined;
  return {
    session: { externalSessionId: state.externalSessionId, workingDirectory },
    turn: state.turnKey ? { key: state.turnKey, started: type === "turn_started" } : undefined,
    activity: { type, occurredAt, model: state.modelIdentifier, effort: state.reasoningEffort },
    eventKey: createHash("sha256")
      .update(JSON.stringify([state.externalSessionId, key]))
      .digest("hex"),
    offset,
  };
}

const codex: Adapter = (row, previous, offset) => {
  if (!["event_msg", "session_meta", "turn_context", "response_item"].includes(String(row.type)))
    return;
  const payload = object(row.payload);
  const sessionId =
    row.type === "session_meta" ? identifier(payload.id) : previous?.externalSessionId;
  if (!sessionId) return;
  const state: Extract<ParserState, { agentId: "codex" }> =
    previous?.agentId === "codex" && previous.externalSessionId === sessionId
      ? { ...previous }
      : { version: 1, agentId: "codex", externalSessionId: sessionId };
  let type: ParsedRecord["activity"]["type"];
  let counts: Usage | undefined;
  let outcome: NonNullable<ParsedRecord["turn"]>["outcome"];
  const turn = identifier(payload.turn_id);
  if (row.type === "session_meta") type = "session_started";
  else if (row.type === "turn_context") {
    state.turnKey = turn ?? state.turnKey;
    state.modelIdentifier = identifier(payload.model);
    state.reasoningEffort = identifier(payload.effort);
    type = "model_changed";
  } else if (row.type === "response_item") {
    switch (payload.type) {
      case "function_call":
      case "custom_tool_call":
        type = "tool_called";
        break;
      case "function_call_output":
      case "custom_tool_call_output":
        type = "tool_result";
        break;
      case "message":
        if (payload.role !== "assistant") return;
        type = "model_activity";
        break;
      default:
        return;
    }
  } else {
    state.turnKey = turn ?? state.turnKey;
    switch (payload.type) {
      case "task_started":
      case "turn_started":
        state.turnKey = turn ?? "turn-" + offset;
        type = "turn_started";
        break;
      case "task_complete":
      case "turn_completed":
        outcome = "completed";
        type = "turn_completed";
        break;
      case "turn_aborted":
        outcome = "cancelled";
        type = "turn_cancelled";
        break;
      case "turn_failed":
        outcome = "failed";
        type = "turn_failed";
        break;
      case "context_compacted":
        type = "context_compacted";
        break;
      case "error":
        type = "error";
        break;
      case "token_count": {
        if (!payload.info) return;
        const info = object(payload.info);
        const total = usage(info.total_token_usage, true);
        counts = usage(info.last_token_usage, true);
        if (total && total.inputTokens !== null && total.outputTokens !== null) {
          const before = state.counter;
          const delta = (current: bigint | null, old: string | null | undefined) =>
            current === null ? null : current - BigInt(old ?? 0);
          const difference = {
            inputTokens: delta(total.inputTokens, before?.inputTokens),
            outputTokens: delta(total.outputTokens, before?.outputTokens),
            cacheReadTokens: delta(total.cacheReadTokens, before?.cacheReadTokens),
            cacheWriteTokens: null,
            reasoningTokens: delta(total.reasoningTokens, before?.reasoningTokens),
          };
          const values = Object.values(difference);
          if (before && values.every((n) => n === null || n === 0n)) return;
          if (!values.some((n) => n !== null && n < 0n)) counts = difference;
          else counts ??= total;
          state.counter = {
            lifecycleId: sessionId,
            nextOrdinal: String(BigInt(before?.nextOrdinal ?? 0) + 1n),
            inputTokens: String(total.inputTokens),
            outputTokens: String(total.outputTokens),
            cacheReadTokens: total.cacheReadTokens?.toString() ?? null,
            cacheWriteTokens: null,
            reasoningTokens: total.reasoningTokens?.toString() ?? null,
          };
        }
        if (!counts) return;
        if (
          counts.reasoningTokens !== null &&
          counts.outputTokens !== null &&
          counts.reasoningTokens > counts.outputTokens
        )
          counts.reasoningTokens = null;
        type = "model_activity";
        break;
      }
      default:
        return;
    }
  }
  const record = metadata(state, row, type, offset, String(offset), payload.cwd);
  if (type === "tool_called") record.activity.toolName = identifier(payload.name);
  record.usage = counts;
  if (outcome) {
    if (record.turn) record.turn.outcome = outcome;
    delete state.turnKey;
  }
  return { state, record };
};

const claude: Adapter = (row, previous, offset) => {
  if (row.type !== "user" && row.type !== "assistant") return;
  const externalSessionId = identifier(row.sessionId);
  if (!externalSessionId) throw new Error("INVALID_LINE");
  const state: ParserState =
    previous?.agentId === "claude-code" && previous.externalSessionId === externalSessionId
      ? { ...previous }
      : { version: 1, agentId: "claude-code", externalSessionId };
  const message = object(row.message);
  const blocks: Record<string, unknown>[] = Array.isArray(message.content)
    ? message.content.map(object)
    : [];
  const tool = blocks.find((block) => block?.type === "tool_use");
  const result = blocks.some((block) => block?.type === "tool_result");
  const user = row.type === "user";
  const key = identifier(row.uuid) ?? String(offset);
  if (user && !result) state.turnKey = key;
  if (!user) state.modelIdentifier = identifier(message.model) ?? state.modelIdentifier;
  const type = user
    ? result
      ? "tool_result"
      : "turn_started"
    : tool
      ? "tool_called"
      : "model_activity";
  const record = metadata(state, row, type, offset, key, row.cwd);
  if (tool) record.activity.toolName = identifier(tool.name);
  if (!user) {
    record.usage = usage(message.usage, false);
    // Claude can split a single billed response into several content records.
    const messageId = identifier(message.id);
    if (record.usage && messageId) {
      record.usageKey = createHash("sha256")
        .update(JSON.stringify([externalSessionId, messageId]))
        .digest("hex");
    }
    if (record.turn && message.stop_reason === "end_turn") {
      record.turn.outcome = "completed";
      delete state.turnKey;
    }
  }
  return { state, record };
};

export const adapters: ReadonlyMap<string, Adapter> = new Map([
  ["codex", codex],
  ["claude-code", claude],
]);
