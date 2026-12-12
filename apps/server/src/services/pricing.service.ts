import type { PricingRepository } from "../repositories/pricing.repository.ts";
import type { PricingBody } from "../types/model.dto.ts";
import { HttpException } from "../exceptions/http.exception.ts";

export class PricingService {
  private readonly repo: PricingRepository;
  constructor(repo: PricingRepository) {
    this.repo = repo;
  }
  private versions(modelId: string) {
    if (!this.repo.exists(modelId)) throw new HttpException(404, "Model not found");
    const now = Date.now();
    return this.repo
      .versions(undefined, modelId)
      .map((row, i, rows) => {
        const effectiveUntil = rows[i + 1]?.effectiveFrom ?? null;
        return {
          ...row,
          effectiveUntil,
          status:
            row.effectiveFrom > now
              ? "scheduled"
              : effectiveUntil !== null && effectiveUntil <= now
                ? "historical"
                : "active",
        };
      })
      .reverse();
  }
  history(modelId: string) {
    return this.repo.transaction(() => this.versions(modelId));
  }
  save(modelId: string, body: PricingBody, id?: string) {
    return this.repo.transaction(() => {
      const versions = this.versions(modelId);
      if (id && !versions.some((v) => v.id === id))
        throw new HttpException(404, "Pricing version not found");
      if (versions.some((v) => v.id !== id && v.effectiveFrom === body.effectiveFrom))
        throw new HttpException(409, "A price already starts at this time.");
      const saved = this.repo.save(modelId, body, id);
      return this.versions(modelId).find((v) => v.id === saved.id)!;
    }, true);
  }
}
