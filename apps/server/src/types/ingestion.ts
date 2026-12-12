import type { ActivityEvent, IngestionCheckpoint, TokenUsage, Turn } from "../db/index.ts";

export type ParserState = NonNullable<IngestionCheckpoint["parserState"]>;
export type Usage = Pick<
  TokenUsage,
  "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "reasoningTokens"
>;
export interface ParsedRecord {
  session: { externalSessionId: string; workingDirectory?: string };
  turn?: { key: string; started: boolean; outcome?: Turn["outcome"] };
  activity: {
    type: ActivityEvent["eventType"];
    occurredAt: number;
    toolName?: string;
    model?: string;
    effort?: string;
  };
  usage?: Usage;
  usageKey?: string;
  eventKey: string;
  offset: bigint;
}

export interface ParseResult {
  state: ParserState;
  record: ParsedRecord;
}
export type Adapter = (
  row: Record<string, unknown>,
  state: ParserState | null,
  offset: bigint,
) => ParseResult | undefined;

export type Diagnostic =
  | "INVALID_LINE"
  | "UNSUPPORTED_RECORD"
  | "OUTSIDE_SOURCE"
  | "SOURCE_UNAVAILABLE"
  | "FILE_UNAVAILABLE"
  | "WRITE_FAILED"
  | "UNSUPPORTED_AGENT"
  | "SOURCE_CHANGED";
export type Diagnostics = Partial<Record<Diagnostic, number>>;
