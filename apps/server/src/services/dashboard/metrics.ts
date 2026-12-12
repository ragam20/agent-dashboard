import type { TokenUsage } from "../../db/index.ts";
export type Usage = Pick<
  TokenUsage,
  "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "reasoningTokens"
>;
const categories = ["input", "output", "cacheRead", "cacheWrite"] as const;

export class Tokens {
  private sums = { input: 0n, output: 0n, cacheRead: 0n, cacheWrite: 0n };
  private missing = new Set<string>();
  private known = new Set<string>();
  private reasoning: bigint | null = null;
  total = 0n;
  add(row: Usage) {
    if (row.reasoningTokens !== null) this.reasoning = (this.reasoning ?? 0n) + row.reasoningTokens;
    for (const key of categories) {
      const value = row[`${key}Tokens`];
      if (value === null) this.missing.add(key);
      else {
        this.known.add(key);
        this.sums[key] += value;
        this.total += value;
      }
    }
  }
  get partial() {
    return this.missing.size > 0;
  }
  ratio() {
    const input = this.total - this.sums.output;
    if (!input || ["input", "cacheRead", "cacheWrite"].some((key) => this.missing.has(key)))
      return null;
    return Number((this.sums.cacheRead * 1000000n + input / 2n) / input) / 10000;
  }
  breakdown() {
    const value = (key: (typeof categories)[number]) =>
      this.known.has(key) ? String(this.sums[key]) : null;
    return {
      input: value("input"),
      output: value("output"),
      cacheRead: value("cacheRead"),
      cacheWrite: value("cacheWrite"),
      total: String(this.total),
      partial: this.partial,
    };
  }
  sessionBreakdown() {
    return {
      ...this.breakdown(),
      reasoning: this.reasoning?.toString() ?? null,
      partial: this.partial || !this.known.size,
    };
  }
}
