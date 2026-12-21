import { createHash } from "node:crypto";
import { z } from "zod";
import type { Row } from "../../types/ingestion.ts";
import { identifier, object } from "./metadata.ts";

const id = z.string();
const pair = z.tuple([id, id]);
const count = z.int().min(-1).nullable();
const usage = z.strictObject({
  input_tokens: count,
  output_tokens: count,
  cache_read_input_tokens: count,
  cache_creation_input_tokens: count,
  reasoning_output_tokens: count,
});

// Only the fields used to rebuild cross-file ownership and final snapshot indexes.
const observation = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("session_meta"),
    payload: z.strictObject({
      id: id.optional(),
      parent_thread_id: id.optional(),
      forked_from_id: id.optional(),
      spawnParent: id.optional(),
    }),
  }),
  z.strictObject({
    type: z.literal("event_msg"),
    payload: z.strictObject({ type: id, turn_id: id.optional(), new_thread_id: id.optional() }),
  }),
  z.strictObject({
    type: z.literal("assistant"),
    sessionId: id.optional(),
    agentId: id.optional(),
    isSidechain: z.boolean(),
    requestId: id,
    message: z.strictObject({
      id,
      model: id.optional(),
      stop_reason: id.optional(),
      usage: usage.optional(),
    }),
  }),
]);

export const resumeSchema = z.strictObject({
  modified: z.string().regex(/^-?\d+$/),
  prefix: z.int().nonnegative(),
  rejectedPrefix: z
    .strictObject({ skippedEvents: z.int().nonnegative(), failedEvents: z.int().nonnegative() })
    .optional(),
  start: z.string().regex(/^\d+$/),
  boundary: id,
  anchor: z.strictObject({ offset: z.string().regex(/^\d+$/), marker: id }).nullable(),
  observations: z.array(observation),
  cursor: z.discriminatedUnion("agentId", [
    z.strictObject({ agentId: z.literal("grok") }),
    z.strictObject({
      agentId: z.literal("codex"),
      owned: z.boolean(),
      ownership: id,
      observed: z.array(id),
      partialTurns: z.array(id),
      ordinals: z.array(z.tuple([id, z.string().regex(/^\d+$/)])),
      occurrences: z.array(z.tuple([id, z.int().positive()])),
      contexts: z.array(
        z.tuple([
          id,
          z.strictObject({ modelIdentifier: id.optional(), reasoningEffort: id.optional() }),
        ]),
      ),
    }),
    z.strictObject({
      agentId: z.literal("claude-code"),
      turns: z.array(pair),
      completed: z.array(id),
    }),
  ]),
});
export type Resume = z.infer<typeof resumeSchema>;
export type Cursor = Resume["cursor"];
export type Observation = Resume["observations"][number];

export function project(agent: string, row: Row): Observation | undefined {
  if (agent === "codex") {
    if (row.type === "session_meta") {
      const data = object(row.payload);
      const source = data.source as { subagent?: { thread_spawn?: Row } } | undefined;
      return {
        type: row.type,
        payload: {
          id: identifier(data.id),
          parent_thread_id: identifier(data.parent_thread_id),
          forked_from_id: identifier(data.forked_from_id) ?? identifier(data.forked_from),
          spawnParent: identifier(source?.subagent?.thread_spawn?.parent_thread_id),
        },
      };
    }
    if (row.type === "event_msg") {
      const data = object(row.payload);
      if (
        data.type === "task_started" ||
        data.type === "turn_started" ||
        data.type === "collab_agent_spawn_end"
      )
        return {
          type: row.type,
          payload: {
            type: data.type,
            turn_id: identifier(data.turn_id),
            new_thread_id: identifier(data.new_thread_id) ?? identifier(data.new_agent_id),
          },
        };
    }
  } else if (agent === "claude-code" && row.type === "assistant") {
    const msg = object(row.message);
    const requestId = identifier(row.requestId),
      id = identifier(msg.id);
    if (!id || !requestId) return;
    const raw = msg.usage as Row | undefined;
    // Preserve malformed counters as invalid so the adapter rejects the entire snapshot.
    const number = (value: unknown) =>
      value == null
        ? null
        : typeof value === "number" && Number.isSafeInteger(value) && value >= 0
          ? value
          : -1;
    return {
      type: row.type,
      sessionId: identifier(row.sessionId),
      agentId: identifier(row.agentId),
      isSidechain: row.isSidechain === true,
      requestId,
      message: {
        id,
        model: identifier(msg.model),
        stop_reason: identifier(msg.stop_reason),
        usage: raw
          ? {
              input_tokens: number(raw.input_tokens),
              output_tokens: number(raw.output_tokens),
              cache_read_input_tokens: number(raw.cache_read_input_tokens),
              cache_creation_input_tokens: number(raw.cache_creation_input_tokens),
              reasoning_output_tokens: number(raw.reasoning_output_tokens),
            }
          : undefined,
      },
    };
  }
}

// Fingerprint the selected metadata without persisting the source record.
function markerMetadata(row: Row) {
  if (row.params && typeof row.params === "object") {
    const params = row.params as Row;
    const meta = params._meta as Row | undefined;
    const update = params.update as Row | undefined;
    return JSON.stringify([
      identifier(params.sessionId),
      identifier(meta?.eventId),
      identifier(update?.sessionUpdate),
      row.timestamp,
      update?.usage,
    ]);
  }
  const data = (row.payload ?? row.message ?? {}) as Row;
  const total = (data.info as Row | undefined)?.total_token_usage as Row | undefined;
  const count = (value: unknown) => (Number.isSafeInteger(value) ? value : null);
  return JSON.stringify([
    identifier(row.type),
    typeof row.timestamp === "string" ? Date.parse(row.timestamp) : null,
    identifier(row.uuid),
    identifier(data.type),
    identifier(data.id),
    identifier(data.turn_id),
    identifier(data.call_id),
    identifier(row.sessionId),
    count(total?.input_tokens),
    count(total?.output_tokens),
  ]);
}

export function marker(row: Row) {
  return createHash("sha256").update(markerMetadata(row)).digest("hex");
}

export function matchesMarker(row: Row, saved: string) {
  // Older checkpoints stored the projection directly.
  return saved === (saved.startsWith("[") ? markerMetadata(row) : marker(row));
}
