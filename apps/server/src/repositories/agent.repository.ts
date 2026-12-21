import { and, asc, eq, exists, isNotNull } from "drizzle-orm";
import { agents, appSettings, type Agent, type DashboardDatabase } from "../db/index.ts";

export interface IAgentRepository {
  findAll(): Agent[];
  findById(id: string): Agent | undefined;
  enableProfile(id: string, disabledAt: number): void;
}

export class AgentRepository implements IAgentRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  findAll(): Agent[] {
    return this.db.select().from(agents).orderBy(asc(agents.name), asc(agents.id)).all();
  }

  findById(id: string): Agent | undefined {
    return this.db.select().from(agents).where(eq(agents.id, id)).get();
  }

  enableProfile(id: string, disabledAt: number) {
    // A reset may have happened while the CLI was checking this account.
    this.db
      .update(agents)
      .set({ profileDisabledAt: null })
      .where(
        and(
          eq(agents.id, id),
          eq(agents.profileDisabledAt, disabledAt),
          exists(
            this.db.select().from(appSettings).where(isNotNull(appSettings.onboardingCompletedAt)),
          ),
        ),
      )
      .run();
  }
}
