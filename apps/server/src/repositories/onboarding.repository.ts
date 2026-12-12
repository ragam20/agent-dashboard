import { and, eq } from "drizzle-orm";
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

  historyImportPending() {
    return (
      this.db.select().from(appSettings).where(eq(appSettings.id, 1n)).get()
        ?.historyImportPending ?? false
    );
  }

  findSources() {
    return this.db.select().from(agentSources).where(eq(agentSources.current, true)).all();
  }

  saveSources(sources: SourceWrite[], completing: boolean): boolean {
    return this.db.transaction((tx) => {
      if (this.isComplete() === completing) return false;

      const now = Date.now();
      for (const source of sources) {
        const condition = eq(agentSources.agentId, source.agentId);
        const existing = tx
          .select()
          .from(agentSources)
          .where(and(condition, eq(agentSources.current, true)))
          .get();
        if (existing && existing.directoryKey !== source.directoryKey) {
          tx.update(agentSources)
            .set({ enabled: false, current: false, updatedAt: now })
            .where(eq(agentSources.id, existing.id))
            .run();
        }
        tx.insert(agentSources)
          .values(source)
          .onConflictDoUpdate({
            target: [agentSources.agentId, agentSources.directoryKey],
            set: { ...source, current: true, updatedAt: now },
          })
          .run();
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
