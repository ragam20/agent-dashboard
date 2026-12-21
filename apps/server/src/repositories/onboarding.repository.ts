import { and, eq } from "drizzle-orm";
import {
  agents,
  agentSources,
  appSettings,
  excludedSessions,
  modelPricings,
  models,
  projects,
  sessions,
  usageConflicts,
  type DashboardDatabase,
} from "../db/index.ts";
import type { ResetScope } from "../types/onboarding.dto.ts";

type SourceWrite = Pick<
  typeof agentSources.$inferInsert,
  "agentId" | "directory" | "directoryKey" | "discoveryType" | "enabled"
>;

export class OnboardingRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  settings() {
    return this.db.select().from(appSettings).where(eq(appSettings.id, 1n)).get()!;
  }

  reset(scope: ResetScope) {
    this.db.transaction(
      (tx) => {
        const now = Date.now();
        tx.update(agents).set({ profileDisabledAt: now }).run();
        if (scope === "providers") return;

        // Sessions cascade to turns, activity and usage. Sources cascade to checkpoints.
        tx.delete(sessions).run();
        tx.delete(agentSources).run();
        tx.delete(excludedSessions).run();
        tx.delete(usageConflicts).run();
        tx.delete(modelPricings).run();
        tx.delete(models).run();
        tx.delete(projects).run();
        tx.update(appSettings)
          .set({
            onboardingCompletedAt: null,
            historyImportPending: false,
            autoEnableSources: false,
            updatedAt: now,
          })
          .run();
      },
      { behavior: "immediate" },
    );
  }

  hasHistory(agentId: string) {
    return !!this.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(eq(sessions.agentId, agentId))
      .limit(1)
      .get();
  }

  findSources() {
    return this.db.select().from(agentSources).where(eq(agentSources.current, true)).all();
  }

  saveSources(sources: SourceWrite[], completing: boolean): boolean {
    return this.db.transaction((tx) => {
      if ((this.settings().onboardingCompletedAt !== null) === completing) return false;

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
