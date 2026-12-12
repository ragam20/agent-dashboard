import { sql } from "drizzle-orm";
import { check, index, sqliteTable } from "drizzle-orm/sqlite-core";
import { counter, nonNegative } from "./columns.ts";
import { factColumns, factConstraints } from "./facts.ts";

export const tokenUsages = sqliteTable(
  "token_usages",
  {
    ...factColumns(),
    inputTokens: counter("input_tokens"),
    outputTokens: counter("output_tokens"),
    cacheReadTokens: counter("cache_read_tokens"),
    cacheWriteTokens: counter("cache_write_tokens"),
    reasoningTokens: counter("reasoning_tokens"),
  },
  (t) => [
    ...factConstraints("token_usages", t),
    index("token_usages_model_idx").on(t.modelId, t.agentId, t.occurredAt),
    ...nonNegative(
      t.inputTokens,
      t.outputTokens,
      t.cacheReadTokens,
      t.cacheWriteTokens,
      t.reasoningTokens,
    ),
    check(
      "token_usages_known_category",
      sql`coalesce(${t.inputTokens}, ${t.outputTokens}, ${t.cacheReadTokens}, ${t.cacheWriteTokens}) IS NOT NULL`,
    ),
    check("token_usages_reasoning_subset", sql`${t.reasoningTokens} <= ${t.outputTokens}`),
  ],
);
