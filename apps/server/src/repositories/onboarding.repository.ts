import { eq } from "drizzle-orm";
import { agentSources, appSettings, type DashboardDatabase } from "../db/index.ts";

type SourceWrite = Pick<
  typeof agentSources.$inferInsert,
  "agentId" | "directory" | "directoryKey" | "discoveryType" | "enabled"
>;

export class OnboardingRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  isComplete(): boolean {
    const settings = this.db.select().from(appSettings).where(eq(appSettings.id, 1n)).get();
    return settings?.onboardingCompletedAt != null;
  }

  findSources() {
    return this.db.select().from(agentSources).all();
  }

  saveSources(sources: SourceWrite[], completing: boolean): boolean {
    return this.db.transaction((tx) => {
      if (this.isComplete() === completing) return false;

      const now = Date.now();
      for (const source of sources) {
        const condition = eq(agentSources.agentId, source.agentId);
        const existing = tx
          .select({ id: agentSources.id })
          .from(agentSources)
          .where(condition)
          .get();
        if (existing) {
          tx.update(agentSources)
            .set({ ...source, updatedAt: now })
            .where(eq(agentSources.id, existing.id))
            .run();
        } else {
          tx.insert(agentSources).values(source).run();
        }
      }

      if (completing) {
        tx.update(appSettings)
          .set({ onboardingCompletedAt: now, updatedAt: now })
          .where(eq(appSettings.id, 1n))
          .run();
      }
      return true;
    });
  }
}
