import { and, eq } from "drizzle-orm";
import { modelPricings as p, models as m, type DashboardDatabase } from "../db/index.ts";
import type { PricingBody } from "../types/model.dto.ts";

export class PricingRepository {
  private readonly db: DashboardDatabase;
  constructor(db: DashboardDatabase) {
    this.db = db;
  }
  transaction<T>(fn: () => T, write = false) {
    return this.db.transaction(fn, { behavior: write ? "immediate" : "deferred" });
  }
  exists(id: string) {
    return !!this.db.select({ id: m.id }).from(m).where(eq(m.id, id)).get();
  }
  versions(agent?: string, modelId?: string) {
    return this.db
      .select({ version: p })
      .from(p)
      .innerJoin(m, eq(p.modelId, m.id))
      .where(
        and(agent ? eq(m.agentId, agent) : undefined, modelId ? eq(p.modelId, modelId) : undefined),
      )
      .orderBy(p.modelId, p.effectiveFrom)
      .all()
      .map((row) => row.version);
  }
  save(modelId: string, body: PricingBody, id?: string) {
    const fields = { id: p.id };
    return id
      ? this.db
          .update(p)
          .set(body)
          .where(and(eq(p.modelId, modelId), eq(p.id, id)))
          .returning(fields)
          .get()
      : this.db
          .insert(p)
          .values({ modelId, ...body })
          .returning(fields)
          .get();
  }
}
