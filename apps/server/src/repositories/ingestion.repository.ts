import { and, eq, sql } from "drizzle-orm";
import { basename, normalize } from "node:path";
import {
  activityEvents,
  agentSources,
  excludedSessions,
  ingestionCheckpoints,
  models,
  projects,
  sessions,
  tokenUsages,
  turns,
  type AgentSource,
  type DashboardDatabase,
} from "../db/index.ts";
import type { ParsedRecord } from "../types/ingestion.ts";

type Checkpoint = typeof ingestionCheckpoints.$inferInsert;

export class IngestionRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  activeSources() {
    return this.db.select().from(agentSources).where(eq(agentSources.enabled, true)).all();
  }

  checkpoint(sourceId: string, path: string) {
    return this.db
      .select()
      .from(ingestionCheckpoints)
      .where(
        and(
          eq(ingestionCheckpoints.agentSourceId, sourceId),
          eq(ingestionCheckpoints.filePathKey, path),
        ),
      )
      .get();
  }

  finish(source: AgentSource, lastErrorCode: string | null) {
    const now = Date.now();
    this.db
      .update(agentSources)
      .set({
        lastAttemptAt: now,
        lastSyncedAt: lastErrorCode ? undefined : now,
        lastErrorCode,
      })
      .where(
        and(eq(agentSources.id, source.id), eq(agentSources.directoryKey, source.directoryKey)),
      )
      .run();
  }

  commit(source: AgentSource, batch: ParsedRecord[], checkpoint: Checkpoint) {
    return this.db.transaction((tx) => {
      const active = tx.select().from(agentSources).where(eq(agentSources.id, source.id)).get();
      if (!active?.enabled || active.directoryKey !== source.directoryKey) return false;
      const agentId = source.agentId;
      const now = Date.now();
      for (const { session, turn, activity, usage, usageKey, eventKey, offset } of batch) {
        const { externalSessionId, workingDirectory } = session;
        if (
          tx
            .select()
            .from(excludedSessions)
            .where(
              and(
                eq(excludedSessions.agentId, agentId),
                eq(excludedSessions.externalSessionId, externalSessionId),
              ),
            )
            .get()
        )
          continue;
        const at = activity.occurredAt;
        let projectId: string | undefined;
        if (workingDirectory) {
          const directoryKey = normalize(workingDirectory);
          tx.insert(projects)
            .values({
              workingDirectory,
              directoryKey,
              name: basename(directoryKey) || directoryKey,
            })
            .onConflictDoNothing()
            .run();
          projectId = tx
            .select({ id: projects.id })
            .from(projects)
            .where(eq(projects.directoryKey, directoryKey))
            .get()?.id;
        }
        const sessionId = tx
          .insert(sessions)
          .values({
            agentId,
            externalSessionId,
            workingDirectory,
            projectId,
            startedAt: at,
            lastActivityAt: at,
          })
          .onConflictDoUpdate({
            target: [sessions.agentId, sessions.externalSessionId],
            set: {
              workingDirectory,
              projectId,
              updatedAt: now,
              startedAt: sql`min(coalesce(started_at, ${at}), ${at})`,
              lastActivityAt: sql`max(coalesce(last_activity_at, ${at}), ${at})`,
            },
          })
          .returning({ id: sessions.id })
          .get().id;
        let turnId: string | undefined;
        if (turn) {
          const times = {
            startedAt: turn.started ? at : undefined,
            endedAt: turn.outcome ? at : undefined,
            outcome: turn.outcome,
          };
          turnId = tx
            .insert(turns)
            .values({ sessionId, turnKey: turn.key, ...times })
            .onConflictDoUpdate({
              target: [turns.sessionId, turns.turnKey],
              set: {
                ...times,
                startedAt: turn.started ? sql`min(coalesce(ended_at, ${at}), ${at})` : undefined,
                endedAt: turn.outcome ? sql`max(coalesce(started_at, ${at}), ${at})` : undefined,
                updatedAt: now,
              },
            })
            .returning({ id: turns.id })
            .get().id;
        }
        let modelId: string | undefined;
        if (activity.model) {
          modelId = tx
            .insert(models)
            .values({
              agentId,
              modelIdentifier: activity.model,
              displayName: activity.model,
              firstSeenAt: at,
              lastSeenAt: at,
            })
            .onConflictDoUpdate({
              target: [models.agentId, models.modelIdentifier],
              set: {
                firstSeenAt: sql`min(coalesce(first_seen_at, ${at}), ${at})`,
                lastSeenAt: sql`max(coalesce(last_seen_at, ${at}), ${at})`,
                updatedAt: now,
              },
            })
            .returning({ id: models.id })
            .get().id;
        }
        const fact = {
          agentId,
          sessionId,
          turnId,
          modelId,
          eventKey,
          occurredAt: at,
          reasoningEffort: activity.effort,
        };
        tx.insert(activityEvents)
          .values({
            ...fact,
            eventType: activity.type,
            toolName: activity.toolName,
            sourceOrder: offset,
          })
          .onConflictDoNothing()
          .run();
        if (usage)
          tx.insert(tokenUsages)
            .values({ ...fact, eventKey: usageKey ?? eventKey, ...usage })
            .onConflictDoNothing()
            .run();
      }
      tx.insert(ingestionCheckpoints)
        .values(checkpoint)
        .onConflictDoUpdate({
          target: [ingestionCheckpoints.agentSourceId, ingestionCheckpoints.filePathKey],
          set: { ...checkpoint, updatedAt: now },
        })
        .run();
      return true;
    });
  }
}
