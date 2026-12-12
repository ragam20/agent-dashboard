import type { Cursor } from "./resume.ts";
import type { ParsedRecord, Parser, ParserState, Report, Row } from "../../types/ingestion.ts";
import { identifier, metadata, object } from "./metadata.ts";
import { increment } from "./codex-usage.ts";

export type Header = { id: string; fork?: string; copied?: string };

// Only the first copied header identifies a fork. Its own parents belong to the copied thread.
export function headerParents(header: Header, data: Row) {
  const id = identifier(data.id);
  if (!id) return [];
  if (id !== header.id) {
    if (header.copied) return [];
    header.copied = id;
    header.fork = id;
    return [id];
  }
  const fork = identifier(data.forked_from_id) ?? identifier(data.forked_from);
  header.fork ??= fork;
  return [identifier(data.parent_thread_id), identifier(data.spawnParent), fork];
}

type Thread = { parent?: string; turns: Set<string> };

const ignoredRows = new Set([
  "world_state",
  "retained_context",
  "inter_agent_communication_metadata",
]);

export class CodexIndex {
  private headers = new Map<string, Header>();
  private invalidHeaders = new Set<string>();
  private threads = new Map<string, Thread>();
  private conflicts = new Set<string>();

  link(id: string, parent?: string) {
    const thread = this.threads.get(id) ?? { turns: new Set<string>(), parent };
    if (parent && thread.parent && thread.parent !== parent) this.conflicts.add(id);
    thread.parent ??= parent;
    this.threads.set(id, thread);
    return thread;
  }

  observe(path: string, row: Row) {
    if (row.type !== "session_meta" && row.type !== "event_msg") return;
    const data = object(row.payload);
    let header = this.headers.get(path);
    if (row.type === "session_meta") {
      const id = identifier(data.id);
      if (!id || this.invalidHeaders.has(path)) {
        if (!header) this.invalidHeaders.add(path);
        return;
      }
      header ??= { id };
      this.headers.set(path, header);
      for (const parent of headerParents(header, data)) this.link(header.id, parent);
    } else if (header) {
      const turn = identifier(data.turn_id);
      if (turn && (data.type === "task_started" || data.type === "turn_started"))
        this.link(header.id).turns.add(turn);
      const child = identifier(data.new_thread_id) ?? identifier(data.new_agent_id);
      if (data.type === "collab_agent_spawn_end" && child) this.link(child, header.id);
    }
  }

  parser(path: string, report: Report, previous?: ParserState | null, cursor?: Cursor): Parser {
    const header = this.headers.get(path);
    const seen = new Set<string>();
    const inherited = new Set<string>();
    let current = header?.id;
    let conflict = false;
    while (current) {
      if (seen.has(current) || this.conflicts.has(current)) {
        conflict = true;
        for (const id of seen) this.conflicts.add(id);
        report("RELATION_CONFLICT");
        break;
      }
      seen.add(current);
      const thread = this.threads.get(current);
      if (current !== header?.id) thread?.turns.forEach((turn) => inherited.add(turn));
      current = thread?.parent;
    }
    const parent = header && !conflict ? this.threads.get(header.id)?.parent : undefined;
    const shared =
      header && [...(this.threads.get(header.id)?.turns ?? [])].some((turn) => inherited.has(turn));
    const fork = !!header?.fork || (!!parent && !!shared);
    const unresolved =
      fork &&
      (conflict || !parent || !this.threads.get(parent)?.turns.size || (header?.copied && !shared));
    if (unresolved) report("FORK_DEFERRED");
    const ownership = JSON.stringify([
      parent,
      fork,
      !!unresolved,
      conflict,
      [...(this.threads.get(header?.id ?? "")?.turns ?? [])]
        .filter((turn) => inherited.has(turn))
        .sort(),
    ]);
    const saved = cursor?.agentId === "codex" ? cursor : undefined;
    const observed = new Set<string>(saved?.observed);
    const partialTurns = new Set<string>(saved?.partialTurns);
    const ordinals = new Map<string, string>(saved?.ordinals);
    const occurrences = new Map<string, number>(saved?.occurrences);
    const contexts = new Map<string, { modelIdentifier?: string; reasoningEffort?: string }>(
      saved?.contexts,
    );
    const starts = new Map<string, ParsedRecord>();
    let owned = saved?.owned ?? !fork;
    let state = previous?.agentId === "codex" ? structuredClone(previous) : undefined;
    const parser: Parser = {
      state: state ?? null,
      replay: !!saved && (saved.ownership !== ownership || state?.externalSessionId !== header?.id),
      cursor: () => ({
        agentId: "codex",
        ownership,
        owned,
        observed: [...observed],
        partialTurns: [...partialTurns],
        ordinals: [...ordinals],
        occurrences: [...occurrences],
        contexts: [...contexts],
      }),
      relationConflicts: this.conflicts,
      inheritedTurns:
        header && fork && !unresolved ? { session: header.id, keys: inherited } : undefined,
      parse(row, offset) {
        if (ignoredRows.has(String(row.type))) return [];
        if (
          !header ||
          !["session_meta", "turn_context", "event_msg", "response_item", "compacted"].includes(
            String(row.type),
          )
        )
          return;
        const data = object(row.payload);
        const turn = identifier(data.turn_id);
        let type: ParsedRecord["activity"]["type"];
        let usage: ParsedRecord["usage"];
        let outcome: NonNullable<ParsedRecord["turn"]>["outcome"];
        const call = identifier(data.call_id);
        const related =
          identifier(data.new_thread_id) ??
          identifier(data.new_agent_id) ??
          identifier(data.receiver_thread_id);
        if (row.type === "session_meta") {
          if (state || identifier(data.id) !== header.id) return [];
          state = { version: 1, agentId: "codex", externalSessionId: header.id };
          type = "session_started";
        } else if (!state) return;
        else if (unresolved) {
          parser.deferred ??= offset;
          return [];
        } else if (row.type === "turn_context") {
          const context = {
            modelIdentifier: identifier(data.model),
            reasoningEffort: identifier(data.effort),
          };
          if (turn) {
            contexts.set(turn, context);
            const start = starts.get(turn);
            if (start && !start.activity.model) {
              start.activity.model = context.modelIdentifier;
              start.activity.effort = context.reasoningEffort;
            }
          }
          if (turn && turn === state.turnKey) Object.assign(state, context);
          type = "model_changed";
        } else if (row.type === "compacted") type = "context_compacted";
        else if (row.type === "response_item") {
          switch (data.type) {
            case "function_call":
            case "custom_tool_call":
            case "web_search_call":
            case "local_shell_call":
              type = "tool_called";
              break;
            case "function_call_output":
            case "custom_tool_call_output":
              type = "tool_result";
              break;
            case "message":
              if (data.role !== "assistant") return [];
              type = "model_activity";
              break;
            case "reasoning":
              type = "model_activity";
              break;
            case "configuration_update":
            case "additional_tools":
              return [];
            default:
              return;
          }
        } else {
          switch (data.type) {
            case "task_started":
            case "turn_started":
              if (!turn) {
                delete state.turnKey;
                delete state.modelIdentifier;
                delete state.reasoningEffort;
                if (fork) owned = false;
                return;
              }
              owned = !fork || !inherited.has(turn);
              if (state.counter) state.counter.nextOrdinal = ordinals.get(turn) ?? "0";
              state.turnKey = turn;
              state.modelIdentifier = contexts.get(turn)?.modelIdentifier;
              state.reasoningEffort = contexts.get(turn)?.reasoningEffort;
              type = "turn_started";
              break;
            case "task_complete":
            case "turn_completed":
              outcome = "completed";
              type = "turn_completed";
              break;
            case "turn_failed":
              outcome = "failed";
              type = "turn_failed";
              break;
            case "turn_aborted":
              outcome = "cancelled";
              type = "turn_cancelled";
              break;
            case "context_compacted":
              type = "context_compacted";
              break;
            case "collab_agent_spawn_end":
              type = "subagent_started";
              break;
            case "collab_close_end":
              type = "subagent_finished";
              break;
            case "error":
              type = "error";
              break;
            case "token_count":
              if (!data.info) return [];
              usage = increment(
                state,
                object(data.info),
                report,
                owned && (!turn || turn === state.turnKey),
                observed,
                partialTurns,
              );
              if (!usage) return [];
              type = "model_activity";
              break;
            case "item_completed":
            case "thread_settings_applied":
              return [];
            default:
              return;
          }
        }
        parser.state = state;
        if (type !== "session_started" && (!owned || (fork && turn && inherited.has(turn))))
          return [];
        if (outcome && !turn) {
          delete state.turnKey;
          delete state.modelIdentifier;
          delete state.reasoningEffort;
          return;
        }
        const target = row.type === "turn_context" || outcome ? turn : (turn ?? state.turnKey);
        const context = target ? contexts.get(target) : undefined;
        const view = {
          ...state,
          turnKey: target,
          modelIdentifier: context?.modelIdentifier,
          reasoningEffort: context?.reasoningEffort,
        };
        if (row.type === "turn_context" && !turn) view.modelIdentifier = identifier(data.model);
        const key = [
          type,
          header.id,
          target ?? "",
          call ?? identifier(data.id) ?? related ?? "",
          identifier(data.type) ?? "",
        ];
        const base = JSON.stringify(key);
        const ordinal = occurrences.get(base) ?? 0;
        occurrences.set(base, ordinal + 1);
        const record = metadata(
          view,
          row,
          type,
          offset,
          JSON.stringify([...key, ordinal]),
          data.cwd,
        );
        record.session.parent = parent;
        if (type === "turn_started" && turn) starts.set(turn, record);
        if (type === "tool_called" || type === "tool_result") {
          record.activity.toolCallId = call;
          record.activity.toolName = identifier(data.name);
          if (data.status === "completed") record.activity.status = "success";
          if (data.status === "failed") record.activity.status = "failure";
        }
        if (type === "subagent_started" || type === "subagent_finished")
          record.activity.relatedExternalSessionId = related;
        if (usage && state.counter) {
          ordinals.set(state.turnKey!, state.counter.nextOrdinal);
          record.usage = usage;
          record.usageKey = JSON.stringify([
            "usage",
            header.id,
            target,
            Number(state.counter.nextOrdinal) - 1,
          ]);
        }
        if (outcome && record.turn) {
          record.turn.outcome = outcome;
          if (turn === state.turnKey) {
            delete state.turnKey;
            delete state.modelIdentifier;
            delete state.reasoningEffort;
          }
        }
        return [record];
      },
    };
    return parser;
  }
}
