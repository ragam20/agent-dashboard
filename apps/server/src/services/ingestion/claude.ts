import type { Cursor } from "./resume.ts";
import type {
  ParsedRecord,
  Parser,
  ParserState,
  Report,
  Row,
  Usage,
} from "../../types/ingestion.ts";
import { identifier, metadata, object, sameUsage, tokens } from "./metadata.ts";

const ignoredRows = new Set([
  "api-request",
  "api-request-blob",
  "api-request-shape",
  "last-prompt",
  "permission-mode",
  "mode",
  "attachment",
  "atis-latch",
  "ai-title",
  "agent-name",
  "file-history-snapshot",
  "file-history-delta",
  "cost-state",
  "queue-operation",
]);

export function owner(row: Row) {
  const session = identifier(row.sessionId);
  if (!session) return;
  if (row.isSidechain === true) {
    const agent = identifier(row.agentId);
    if (agent) return { id: JSON.stringify(["subagent", session, agent]), parent: session };
    return;
  }
  return { id: session, parent: undefined };
}

function terminal(message: Row) {
  return [
    "end_turn",
    "tool_use",
    "max_tokens",
    "stop_sequence",
    "pause_turn",
    "refusal",
    "model_context_window_exceeded",
  ].includes(String(message.stop_reason));
}

function requestKey(row: Row, message: Row) {
  const id = identifier(message.id);
  const request = identifier(row.requestId);
  if (id && request) return JSON.stringify(["usage", id, request]);
}

function snapshot(value: unknown): Usage {
  const data = object(value);
  const inputTokens = tokens(data.input_tokens);
  const outputTokens = tokens(data.output_tokens);
  const cacheReadTokens = tokens(data.cache_read_input_tokens);
  const cacheWriteTokens = tokens(data.cache_creation_input_tokens);
  const reasoningTokens = tokens(data.reasoning_output_tokens);
  if (
    [inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens].every((v) => v === null) ||
    (reasoningTokens !== null && (outputTokens === null || reasoningTokens > outputTokens))
  )
    throw new Error("INVALID_LINE");
  return { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens };
}

type Group = {
  owner?: string;
  stop?: string;
  model?: string;
  usage?: Usage;
  conflict: boolean;
  reported?: boolean;
};
export class ClaudeIndex {
  readonly excluded = new Set<string>();

  isExcluded(row: Row) {
    const session = owner(row);
    return (
      this.excluded.has(session?.id ?? "") || this.excluded.has(identifier(row.sessionId) ?? "")
    );
  }

  private groups = new Map<string, Group>();

  observe(_path: string, row: Row) {
    if (row.type !== "assistant" || this.isExcluded(row)) return;
    const message = object(row.message);
    const key = requestKey(row, message);
    if (!key) return;
    const id = owner(row)?.id;
    const group: Group = this.groups.get(key) ?? { owner: id, conflict: false };
    this.groups.set(key, group);
    if (!id || group.owner !== id) group.conflict = true;
    if (!terminal(message) || !message.usage) return;
    const model = identifier(message.model);
    const stop = identifier(message.stop_reason);
    try {
      const final = snapshot(message.usage);
      if (
        group.usage &&
        (!sameUsage(group.usage, final) ||
          group.stop !== stop ||
          (model && group.model && model !== group.model))
      )
        group.conflict = true;
      group.usage = final;
      group.stop = stop;
      group.model ??= model;
    } catch {
      group.conflict = true;
    }
  }

  parser(
    _path: string,
    report: Report,
    previousState?: ParserState | null,
    cursor?: Cursor,
  ): Parser {
    const groups = this.groups;
    const saved = cursor?.agentId === "claude-code" ? cursor : undefined;
    const turns = new Map<string, string>(saved?.turns);
    const completed = new Set<string>(saved?.completed);
    const conflictingRequests = new Map<string, Set<string>>();
    let pending: Cursor | undefined;
    const position = (): Cursor => ({
      agentId: "claude-code",
      turns: [...turns],
      completed: [...completed],
    });
    const parser: Parser = {
      state: previousState ?? null,
      cursor: () => pending ?? position(),
      conflictingRequests,
      parse: (row, offset) => {
        if (ignoredRows.has(String(row.type))) return [];
        if (row.type !== "user" && row.type !== "assistant") return;
        const message = object(row.message);
        const user = row.type === "user";
        const session = owner(row);
        // Keep parsing relationships and advancing the cursor even for excluded owners.
        const excluded = this.isExcluded(row);
        const key = user || excluded ? undefined : requestKey(row, message);
        const group = key ? groups.get(key) : undefined;
        if (key && group?.conflict) {
          if (session) {
            const owners = conflictingRequests.get(key) ?? new Set<string>();
            owners.add(session.id);
            conflictingRequests.set(key, owners);
          }
          if (!group.reported) report("USAGE_CONFLICT");
          group.reported = true;
        }
        const uuid = identifier(row.uuid);
        if (!session || !uuid) return;
        const blocks = Array.isArray(message.content) ? message.content.map(object) : [];
        const parent = identifier(row.parentUuid);
        const previous = parser.state;
        const linked = parent
          ? turns.get(JSON.stringify([session.id, parent]))
          : previous?.externalSessionId === session.id
            ? previous.turnKey
            : undefined;
        const state: ParserState = {
          version: 1,
          agentId: "claude-code",
          externalSessionId: session.id,
          turnKey: linked && !completed.has(linked) ? linked : undefined,
          modelIdentifier: identifier(message.model),
        };
        const records: ParsedRecord[] = [];
        const add = (type: ParsedRecord["activity"]["type"], ordinal: number) => {
          const record = metadata(
            state,
            row,
            type,
            offset,
            JSON.stringify([session.id, uuid, type, ordinal]),
            row.cwd,
          );
          record.session.parent = session.parent;
          records.push(record);
          return record;
        };
        const boundary =
          user &&
          !row.isMeta &&
          !row.isCompactSummary &&
          !blocks.some((block) => block.type === "tool_result") &&
          (typeof message.content === "string" || blocks.some((block) => block.type === "text"));
        if (boundary) {
          state.turnKey = uuid;
          add("turn_started", 0);
        }
        blocks.forEach((block, index) => {
          if (block.type === "tool_use" || block.type === "server_tool_use") {
            const call = add("tool_called", index);
            call.activity.toolName = identifier(block.name);
            call.activity.toolCallId = identifier(block.id);
          } else if (block.type === "tool_result") {
            const result = add("tool_result", index);
            result.activity.toolCallId = identifier(block.tool_use_id);
            result.activity.status =
              block.is_error === true ? "failure" : block.is_error === false ? "success" : null;
          } else if (!user && (block.type === "text" || block.type === "thinking"))
            add("model_activity", index);
        });
        if (!user) {
          const record = records[0] ?? add("model_activity", 0);
          if (!excluded && !group?.conflict && (!group?.usage || !key)) {
            if (key && parser.deferred === undefined) {
              parser.deferred = offset;
              pending = position();
            }
            if (!group?.reported && (key || message.usage)) report("USAGE_INCOMPLETE");
            if (group) group.reported = true;
          } else if (key && group?.usage && !group.conflict && terminal(message) && message.usage) {
            record.activity.model ??= group.model;
            record.usage = group.usage;
            record.usageKey = key;
          }
          if (
            state.turnKey &&
            (message.stop_reason === "end_turn" || message.stop_reason === "stop_sequence")
          ) {
            const end = add("turn_completed", blocks.length);
            end.turn!.outcome = "completed";
            completed.add(state.turnKey);
            delete state.turnKey;
          }
        }
        if (state.turnKey) turns.set(JSON.stringify([session.id, uuid]), state.turnKey);
        parser.state = state;
        return records;
      },
    };
    return parser;
  }
}
