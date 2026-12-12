import { asc, eq } from "drizzle-orm";
import { agents, type Agent, type DashboardDatabase } from "../db/index.ts";

export interface IAgentRepository {
  findAll(): Agent[];
  findById(id: string): Agent | undefined;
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
}
