import { isAbsolute } from "node:path";
import type { ParsedRecord, ParserState, Row, Usage } from "../../types/ingestion.ts";

export function object(value: unknown): Row {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_LINE");
  return value as Row;
}

export function identifier(value: unknown) {
  if (typeof value === "string" && /^[a-zA-Z0-9_./:-]{1,200}$/.test(value)) return value;
}

export function tokens(value: unknown) {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    throw new Error("INVALID_LINE");
  return BigInt(value);
}

export function sameUsage(a: Usage, b: Usage) {
  return (Object.keys(a) as (keyof Usage)[]).every((key) => a[key] === b[key]);
}

export function metadata(
  state: ParserState,
  row: Row,
  type: ParsedRecord["activity"]["type"],
  offset: bigint,
  eventKey: string,
  cwd: unknown,
): ParsedRecord {
  const at = typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
  const workingDirectory =
    typeof cwd === "string" && isAbsolute(cwd) && !/\p{Cc}/u.test(cwd) && cwd.length <= 4096
      ? cwd
      : undefined;
  return {
    session: { externalSessionId: state.externalSessionId, workingDirectory },
    turn: state.turnKey ? { key: state.turnKey, started: type === "turn_started" } : undefined,
    activity: {
      type,
      occurredAt: Number.isFinite(at) && at >= 0 ? at : null,
      model: state.modelIdentifier,
      effort: state.reasoningEffort,
    },
    eventKey,
    offset,
  };
}
