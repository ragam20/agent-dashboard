import type { ModelPricing } from "../../db/index.ts";
import type { Usage } from "./metrics.ts";

type Event = Usage & { modelId: string | null; at: number | null };
const categories = ["input", "output", "cacheRead", "cacheWrite"] as const;
function scaled(value: string | null) {
  if (value === null) return null;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(12, "0"));
}
function usd(value: bigint) {
  // Twelve price decimals and six more for the per-million unit.
  const digits = (value < 0n ? -value : value).toString().padStart(19, "0");
  const fraction = digits.slice(-18).replace(/0+$/, "");
  return (value < 0n ? "-" : "") + digits.slice(0, -18) + (fraction ? "." + fraction : "");
}
function rates(p: ModelPricing) {
  return {
    from: p.effectiveFrom,
    input: scaled(p.inputPrice),
    output: scaled(p.outputPrice),
    cacheRead: scaled(p.cacheReadPrice),
    cacheWrite: scaled(p.cacheWritePrice),
  };
}

export class PriceBook {
  private versions = new Map<string, ReturnType<typeof rates>[]>();
  constructor(rows: ModelPricing[]) {
    // Repository returns ascending effective times per model.
    for (const row of rows) {
      const list = this.versions.get(row.modelId) ?? [];
      list.push(rates(row));
      this.versions.set(row.modelId, list);
    }
  }
  private lookup(id: string, at: number) {
    const list = this.versions.get(id) ?? [];
    let lo = 0,
      hi = list.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (list[mid].from <= at) lo = mid + 1;
      else hi = mid;
    }
    return { active: list[lo - 1], next: list[lo], count: list.length };
  }
  at(row: Event) {
    return row.modelId && row.at !== null ? this.lookup(row.modelId, row.at).active : undefined;
  }
  status(id: string, now: number) {
    const { active, next, count } = this.lookup(id, now);
    return {
      status: active
        ? categories.every((key) => active[key] !== null)
          ? "configured"
          : "partial"
        : next
          ? "scheduled"
          : "not_configured",
      versionCount: count,
      currentEffectiveFrom: active?.from ?? null,
      nextEffectiveFrom: next?.from ?? null,
    };
  }
}

export class Cost {
  private known = 0n;
  private priced = 0n;
  private amount = 0n;
  private savings = 0n;
  private usagePartial = false;
  private savingsPartial = false;
  private hasSavings = false;
  hasUsage = false;
  add(event: Event, book: PriceBook) {
    this.hasUsage = true;
    const price = book.at(event);
    for (const key of categories) {
      const tokens = event[`${key}Tokens`];
      const cache = key === "cacheRead" || key === "cacheWrite";
      if (tokens === null) {
        this.usagePartial = true;
        if (cache) this.savingsPartial = true;
        continue;
      }
      this.known += tokens;
      const rate = price?.[key];
      if (rate != null) {
        this.amount += tokens * rate;
        this.priced += tokens;
      }
      if (cache && tokens > 0n) {
        if (rate == null || price?.input == null) this.savingsPartial = true;
        else {
          this.savings += tokens * (price.input - rate);
          this.hasSavings = true;
        }
      }
    }
  }
  get scaledCost() {
    return this.amount;
  }
  get scaledSavings() {
    return this.savings;
  }
  summary() {
    const missingPricing = this.known > this.priced;
    return {
      currency: "USD",
      estimatedCost:
        this.hasUsage && (!missingPricing || this.priced > 0n) ? usd(this.amount) : null,
      cacheSavings:
        this.hasUsage && (!this.savingsPartial || this.hasSavings) ? usd(this.savings) : null,
      knownTokens: String(this.known),
      pricedTokens: String(this.priced),
      unpricedTokens: String(this.known - this.priced),
      pricingCoverage: this.known
        ? Number((this.priced * 1000000n + this.known / 2n) / this.known) / 10000
        : null,
      costPartial: this.usagePartial || missingPricing,
      savingsPartial: this.savingsPartial,
      usagePartial: this.usagePartial,
      missingPricing,
    };
  }
}
