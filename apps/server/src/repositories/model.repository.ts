import { and, eq, gte, lt } from "drizzle-orm";
import { models as m, tokenUsages as u } from "../db/index.ts";
import type { Period } from "../services/dashboard/period.ts";
import { SessionRepository, tokenFields } from "./session.repository.ts";

export class ModelRepository extends SessionRepository {
  catalog(agent?: string) {
    return this.db
      .select({
        id: m.id,
        agentId: m.agentId,
        identifier: m.modelIdentifier,
        name: m.displayName,
        firstSeenAt: m.firstSeenAt,
        lastSeenAt: m.lastSeenAt,
      })
      .from(m)
      .where(agent ? eq(m.agentId, agent) : undefined)
      .all();
  }
  usage(agent: string | undefined, bounds: Period) {
    return this.db
      .select({ ...tokenFields, agentId: u.agentId, modelId: u.modelId, at: u.occurredAt })
      .from(u)
      .where(
        and(
          this.validUsage(),
          agent ? eq(u.agentId, agent) : undefined,
          bounds
            ? and(
                gte(u.occurredAt, Math.max(0, bounds.start)),
                lt(u.occurredAt, Math.max(0, bounds.end)),
              )
            : undefined,
        ),
      )
      .all();
  }
}
