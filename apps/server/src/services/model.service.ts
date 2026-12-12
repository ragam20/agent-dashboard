import type { ModelRepository } from "../repositories/model.repository.ts";
import type { PricingRepository } from "../repositories/pricing.repository.ts";
import type { ModelQuery } from "../types/model.dto.ts";
import { period } from "./dashboard/period.ts";
import { Tokens } from "./dashboard/metrics.ts";
import { Cost, PriceBook } from "./dashboard/cost.ts";

export class ModelService {
  private readonly repo: ModelRepository;
  private readonly prices: PricingRepository;
  constructor(repo: ModelRepository, prices: PricingRepository) {
    this.repo = repo;
    this.prices = prices;
  }
  list(q: ModelQuery) {
    const asOf = Date.now();
    const { agent, page, limit } = q;
    const { models, usage, prices } = this.repo.snapshot(() => ({
      models: this.repo.catalog(agent),
      usage: this.repo.usage(agent, period(q, asOf)),
      prices: this.prices.versions(agent),
    }));
    const book = new PriceBook(prices);
    const groups = new Map<string, { tokens: Tokens; cost: Cost }>();
    const unknown = new Set<string>();
    for (const event of usage) {
      if (!event.modelId) unknown.add(event.agentId);
      const key = event.modelId ?? event.agentId;
      const group = groups.get(key) ?? { tokens: new Tokens(), cost: new Cost() };
      group.tokens.add(event);
      group.cost.add(event, book);
      groups.set(key, group);
    }
    const catalog = [
      ...models,
      ...Array.from(unknown, (agentId) => ({
        id: null,
        agentId,
        identifier: null,
        name: "Unknown",
        firstSeenAt: null,
        lastSeenAt: null,
      })),
    ];
    const items = catalog
      .map((model) => {
        const { tokens, cost } = groups.get(model.id ?? model.agentId) ?? {
          tokens: new Tokens(),
          cost: new Cost(),
        };
        return {
          ...model,
          hasUsage: cost.hasUsage,
          tokens: tokens.breakdown(),
          cost: cost.summary(),
          pricing: model.id ? book.status(model.id, asOf) : null,
        };
      })
      .sort((a, b) =>
        a.tokens.total === b.tokens.total
          ? a.name.localeCompare(b.name) || (a.id ?? a.agentId).localeCompare(b.id ?? b.agentId)
          : BigInt(a.tokens.total) > BigInt(b.tokens.total)
            ? -1
            : 1,
      );
    return {
      asOf,
      items: items.slice((page - 1) * limit, page * limit),
      pagination: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) },
    };
  }
}
