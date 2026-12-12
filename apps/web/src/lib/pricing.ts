import DecimalLight from "decimal.js-light";
import type { Category, Prices, Usage } from "@/types/dashboard";

const Decimal = DecimalLight.clone({ precision: 48 });
export const categories: Record<Category, string> = {
  input: "Regular input",
  output: "Output",
  read: "Cache read",
  write: "Cache write",
};
export const keys = Object.keys(categories) as Category[];
export const percent = (part: number, total: number) => (total ? (part * 100) / total : null);
export function usageMetrics(rows: Usage[], prices: Prices) {
  let subtotal = new Decimal(0),
    savings = new Decimal(0);
  let covered = 0,
    cachedPriced = 0,
    knownOutput = 0,
    reasoning = 0,
    attributed = 0;
  const turns = new Set<string>();
  const counts = { input: 0, output: 0, read: 0, write: 0 };
  const unknown = new Set<Category>();
  for (const row of rows) {
    const rates = row.modelId
      ? prices[row.modelId]?.findLast((item) => item.effective <= row.at)
      : null;
    for (const key of keys) {
      const amount = row[key];
      if (amount === null) {
        unknown.add(key);
        continue;
      }
      counts[key] += amount;
      if (row.turnId) {
        attributed += amount;
        turns.add(row.turnId);
      }
      const rate = rates?.[key];
      if (rate == null) continue;
      covered += amount;
      subtotal = subtotal.plus(new Decimal(rate).times(amount));
      if ((key === "read" || key === "write") && rates?.input != null) {
        cachedPriced += amount;
        savings = savings.plus(new Decimal(rates.input).minus(rate).times(amount));
      }
    }
    if (row.reasoning !== null && row.output !== null) {
      reasoning += row.reasoning;
      knownOutput += row.output;
    }
  }
  const cached = counts.read + counts.write;
  const input = counts.input + cached;
  const tokens = input + counts.output;
  const missingInput = unknown.has("input") || unknown.has("read") || unknown.has("write");
  return {
    counts,
    tokens,
    unknown,
    reasoning: knownOutput ? reasoning : null,
    cost: covered ? subtotal.div(1e6).toString() : null,
    coverage: percent(covered, tokens),
    partial: unknown.size > 0 || covered < tokens,
    savings:
      cachedPriced || (rows.length && !cached && !missingInput)
        ? savings.div(1e6).toString()
        : null,
    savingsPartial: cachedPriced < cached || unknown.has("read") || unknown.has("write"),
    average:
      turns.size && !rows.some((row) => row.turnId && keys.some((key) => row[key] === null))
        ? attributed / turns.size
        : null,
    cacheHit: missingInput ? null : percent(counts.read, input),
    cacheWrite: missingInput ? null : percent(counts.write, input),
    reasoningRatio: percent(reasoning, knownOutput),
    reasoningCoverage: percent(knownOutput, counts.output),
  };
}
export type Metrics = ReturnType<typeof usageMetrics>;
