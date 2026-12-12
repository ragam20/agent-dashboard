import type { ParserState, Report, Row, Usage } from "../../types/ingestion.ts";
import { object, tokens } from "./metadata.ts";

type State = Extract<ParserState, { agentId: "codex" }>;
function snapshot(value: unknown) {
  const data = object(value);
  const input = tokens(data.input_tokens);
  const output = tokens(data.output_tokens);
  const read = tokens(data.cached_input_tokens);
  const write = tokens(data.cache_write_input_tokens);
  const reasoning = tokens(data.reasoning_output_tokens);
  const total = tokens(data.total_tokens);
  if (
    input === null ||
    output === null ||
    (total !== null && input + output !== total) ||
    (read !== null && read > input) ||
    (reasoning !== null && reasoning > output)
  )
    throw new Error("INVALID_LINE");
  return { input, output, read, write, reasoning };
}

export function increment(
  state: State,
  info: Row,
  report: Report,
  owned: boolean,
  observed: Set<string>,
  partialTurns: Set<string>,
): Usage | undefined {
  if (!info.total_token_usage) {
    report("USAGE_INCOMPLETE");
    return;
  }
  const total = snapshot(info.total_token_usage);
  const before = state.counter;
  const delta = (value: bigint | null, old: string | null | undefined) =>
    value === null || (before && old == null) ? null : value - BigInt(old ?? 0);
  const input = delta(total.input, before?.inputTokens);
  const output = delta(total.output, before?.outputTokens);
  const read = delta(total.read, before?.cacheReadTokens);
  const write = delta(total.write, before?.cacheWriteTokens);
  const reasoning = delta(total.reasoning, before?.reasoningTokens);
  const values = [input, output, read, write, reasoning];
  // A replayed older snapshot must not rewind the baseline.
  const key = Object.values(total).join(":");
  if (observed.has(key)) {
    if (values.some((value) => value !== null && value < 0n)) report("USAGE_CONFLICT");
    return;
  }
  observed.add(key);
  // Even an unbillable observation establishes the baseline for the next comparison.
  state.counter = {
    lifecycleId: state.externalSessionId,
    nextOrdinal: before?.nextOrdinal ?? "0",
    inputTokens: String(total.input),
    outputTokens: String(total.output),
    cacheReadTokens: total.read?.toString() ?? null,
    cacheWriteTokens: total.write?.toString() ?? null,
    reasoningTokens: total.reasoning?.toString() ?? null,
  };
  if (!owned || (state.turnKey && partialTurns.has(state.turnKey))) return;
  if (!info.last_token_usage || !state.turnKey || input === null || output === null) {
    if (!before && state.turnKey) partialTurns.add(state.turnKey);
    report("USAGE_INCOMPLETE");
    return;
  }
  const last = snapshot(info.last_token_usage);
  if (
    values.some((v) => v !== null && v < 0n) ||
    input !== last.input ||
    output !== last.output ||
    read !== last.read ||
    write !== last.write ||
    reasoning !== last.reasoning ||
    (read !== null && read > input) ||
    (reasoning !== null && reasoning > output)
  ) {
    // A partial first turn has no trustworthy zero-based increment ordinal.
    if (!before) partialTurns.add(state.turnKey);
    report("USAGE_CONFLICT");
    return;
  }
  state.counter.nextOrdinal = String(BigInt(state.counter.nextOrdinal) + 1n);
  return {
    inputTokens: read === null || (write !== null && write > 0n) ? null : input - read,
    outputTokens: output,
    cacheReadTokens: read,
    cacheWriteTokens: write,
    reasoningTokens: reasoning,
  };
}
