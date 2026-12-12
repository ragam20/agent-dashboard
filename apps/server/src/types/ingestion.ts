import type { ActivityEvent, IngestionCheckpoint, TokenUsage, Turn } from "../db/index.ts";

export type ParserState = NonNullable<IngestionCheckpoint["parserState"]>;
export type Usage = Pick<
  TokenUsage,
  "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "reasoningTokens"
>;
export interface ParsedRecord {
  session: { externalSessionId: string; workingDirectory?: string; parent?: string };
  turn?: { key: string; started: boolean; outcome?: Turn["outcome"] };
  activity: {
    type: ActivityEvent["eventType"];
    occurredAt: number | null;
    toolCallId?: string;
    relatedExternalSessionId?: string;
    status?: ActivityEvent["status"];
    toolName?: string;
    model?: string;
    effort?: string;
  };
  usage?: Usage;
  usageKey?: string;
  eventKey: string;
  offset: bigint;
}

export type Row = Record<string, unknown>;
export type Report = (code: Diagnostic) => void;
export interface Reconciliation {
  relationConflicts?: Set<string>;
  legacy?: { events: Map<string, number | null>; usages: Map<string, number | null> };
  conflictingRequests?: Map<string, Set<string>>;
  inheritedTurns?: { session: string; keys: Set<string> };
}
export interface Parser extends Reconciliation {
  cursor(): import("../services/ingestion/resume.ts").Cursor;
  replay?: boolean;
  state: ParserState | null;
  deferred?: bigint;
  parse(row: Row, offset: bigint): ParsedRecord[] | undefined;
}

export type Diagnostic =
  | "USAGE_CONFLICT"
  | "USAGE_INCOMPLETE"
  | "RELATION_CONFLICT"
  | "FORK_DEFERRED"
  | "PROJECT_CHANGED"
  | "INVALID_LINE"
  | "UNSUPPORTED_RECORD"
  | "OUTSIDE_SOURCE"
  | "SOURCE_UNAVAILABLE"
  | "FILE_UNAVAILABLE"
  | "WRITE_FAILED"
  | "UNSUPPORTED_AGENT"
  | "SOURCE_CHANGED";
export type Diagnostics = Partial<Record<Diagnostic, number>>;
