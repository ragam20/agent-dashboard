import { SessionTree, type Writer } from "./session-tree.ts";
import { and, eq, sql } from "drizzle-orm";
import { basename, normalize } from "node:path";
import {
  activityEvents,
  agentSources,
  appSettings,
  type IngestionCheckpoint,
  excludedSessions,
  ingestionCheckpoints,
  models,
  projects,
  sessions,
  tokenUsages,
  usageConflicts,
  turns,
  type AgentSource,
  type DashboardDatabase,
} from "../db/index.ts";
import { sameUsage } from "../services/ingestion/metadata.ts";
import type {
  Diagnostic,
  Diagnostics,
  ParsedRecord,
  Reconciliation,
  Report,
} from "../types/ingestion.ts";

type Checkpoint = typeof ingestionCheckpoints.$inferInsert;

export class IngestionRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  exclusions(agentId: string) {
    return this.db
      .select()
      .from(excludedSessions)
      .where(eq(excludedSessions.agentId, agentId))
      .all();
  }

  codexAncestry() {
    return this.db
      .select({
        id: sessions.externalSessionId,
        parent: sessions.parentExternalSessionId,
        turn: turns.externalTurnId,
      })
      .from(sessions)
      .leftJoin(turns, and(eq(turns.sessionId, sessions.id), sql`${turns.startedAt} is not null`))
      .where(eq(sessions.agentId, "codex"))
      .all();
  }

  hasLegacyFacts(agentId: string) {
    // Parser v1 used hexadecimal keys. All later versions use JSON arrays.
    return [activityEvents, tokenUsages].some(
      (table) =>
        !!this.db
          .select({ id: table.id })
          .from(table)
          .where(
            and(
              eq(table.agentId, agentId),
              sql`${table.eventKey} GLOB '[0-9a-f]*' AND length(${table.eventKey}) = 64`,
            ),
          )
          .limit(1)
          .get(),
    );
  }

  completeImport(processed: AgentSource[]) {
    const active = this.activeSources();
    if (
      active.length !== processed.length ||
      active.some(
        (source) =>
          !processed.some(
            (saved) =>
              saved.id === source.id &&
              saved.directoryKey === source.directoryKey &&
              saved.updatedAt === source.updatedAt,
          ),
      )
    )
      return;
    this.db
      .update(appSettings)
      .set({ historyImportPending: false })
      .where(eq(appSettings.historyImportPending, true))
      .run();
  }

  currentSources() {
    return this.db.select().from(agentSources).where(eq(agentSources.current, true)).all();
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

  finish(source: AgentSource, lastErrorCode: string | null, diagnostics: Diagnostics) {
    const now = Date.now();
    // Keep file warnings visible across idle scans, including for retained history.
    const warnings = this.db.all<{ code: Diagnostic; count: bigint }>(sql`
      SELECT d.key AS code, sum(d.value) AS count
      FROM ingestion_checkpoints AS c, json_each(c.diagnostics) AS d
      WHERE c.agent_source_id = ${source.id}
      GROUP BY d.key
    `);
    for (const { code, count } of warnings) diagnostics[code] = Number(count);
    this.db
      .update(agentSources)
      .set({
        diagnostics,
        lastAttemptAt: now,
        lastSyncedAt: lastErrorCode ? undefined : now,
        lastErrorCode,
      })
      .where(
        and(
          eq(agentSources.id, source.id),
          eq(agentSources.directoryKey, source.directoryKey),
          eq(agentSources.updatedAt, source.updatedAt),
          eq(agentSources.enabled, true),
        ),
      )
      .run();
  }

  commit(
    source: AgentSource,
    batch: ParsedRecord[],
    checkpoint: Checkpoint,
    previous: IngestionCheckpoint | undefined,
    report: Report,
    reconciliation: Reconciliation,
  ) {
    return this.db.transaction((tx) => {
      const active = tx.select().from(agentSources).where(eq(agentSources.id, source.id)).get();
      if (
        !active?.enabled ||
        active.directoryKey !== source.directoryKey ||
        active.updatedAt !== source.updatedAt
      )
        return false;
      const latest = this.checkpoint(source.id, checkpoint.filePathKey);
      if (
        latest?.generation !== previous?.generation ||
        latest?.byteOffset !== previous?.byteOffset ||
        latest?.updatedAt !== previous?.updatedAt
      )
        return false;
      const excluded = new Set(
        tx
          .select({ key: excludedSessions.externalSessionId })
          .from(excludedSessions)
          .where(eq(excludedSessions.agentId, source.agentId))
          .all()
          .map((r) => r.key),
      );
      if (
        excluded.size &&
        batch.some((r) => r.session.parent || r.activity.type === "subagent_started")
      ) {
        const tree = new SessionTree(tx, source.agentId);
        tree.observe(batch);
        for (const key of reconciliation.relationConflicts ?? []) tree.conflicts.add(key);
        tree.propagate(tx, report);
        for (const key of tree.excluded.keys()) excluded.add(key);
      }
      const counts = this.persist(tx, source.agentId, batch, report, reconciliation, excluded);
      const now = Date.now();
      const diagnostics = checkpoint.diagnostics ?? {};
      checkpoint.invalidCount = BigInt(diagnostics.INVALID_LINE ?? 0);
      checkpoint.skippedCount = BigInt(diagnostics.UNSUPPORTED_RECORD ?? 0);
      checkpoint.lastErrorCode = Object.keys(diagnostics)[0] ?? null;
      tx.insert(ingestionCheckpoints)
        .values(checkpoint)
        .onConflictDoUpdate({
          target: [ingestionCheckpoints.agentSourceId, ingestionCheckpoints.filePathKey],
          set: { ...checkpoint, updatedAt: now },
        })
        .run();
      if (counts.sessions || counts.events)
        tx.update(agentSources)
          .set({
            importedSessions: sql`${agentSources.importedSessions} + ${counts.sessions}`,
            importedEvents: sql`${agentSources.importedEvents} + ${counts.events}`,
          })
          .where(eq(agentSources.id, source.id))
          .run();
      return counts;
    });
  }

  persist(
    tx: Writer,
    agentId: string,
    batch: Iterable<ParsedRecord>,
    report: Report,
    reconciliation: Reconciliation,
    excluded: Set<string>,
    allowed?: Set<string>,
  ) {
    const counts = { sessions: 0, events: 0 };
    const visited = new Map<string, { id: string; directory: string | null }>();
    const changed = new Set<string>();
    const divergent = new Set<string>();

    const rejectRequest = (eventKey: string) => {
      if (allowed) {
        const prior = tx
          .select({ key: sessions.externalSessionId })
          .from(tokenUsages)
          .innerJoin(sessions, eq(sessions.id, tokenUsages.sessionId))
          .where(and(eq(tokenUsages.agentId, agentId), eq(tokenUsages.eventKey, eventKey)))
          .get();
        if (prior && !allowed.has(prior.key)) return;
      }
      tx.insert(usageConflicts).values({ agentId, eventKey }).onConflictDoNothing().run();
      tx.delete(tokenUsages)
        .where(and(eq(tokenUsages.agentId, agentId), eq(tokenUsages.eventKey, eventKey)))
        .run();
    };
    for (const [key, owners] of reconciliation.conflictingRequests ?? []) {
      if ([...owners].some((id) => !excluded.has(id) && (!allowed || allowed.has(id))))
        rejectRequest(key);
    }

    // Deleting a proven inherited turn cascades only to its own events and usages.
    const inherited = reconciliation.inheritedTurns;
    if (
      inherited &&
      (!allowed || allowed.has(inherited.session)) &&
      !excluded.has(inherited.session)
    ) {
      const fork = tx
        .select({ id: sessions.id })
        .from(sessions)
        .where(
          and(eq(sessions.agentId, agentId), eq(sessions.externalSessionId, inherited.session)),
        )
        .get();
      if (fork) {
        const stored = tx
          .select({ id: turns.id, key: turns.turnKey })
          .from(turns)
          .where(eq(turns.sessionId, fork.id))
          .all();
        for (const turn of stored) {
          if (inherited.keys.has(turn.key)) tx.delete(turns).where(eq(turns.id, turn.id)).run();
        }
      }
    }
    const now = Date.now();
    for (const { session, turn, activity, usage, usageKey, eventKey, offset } of batch) {
      const { externalSessionId, workingDirectory } = session;

      if (excluded.has(externalSessionId) || (allowed && !allowed.has(externalSessionId))) continue;
      const at = activity.occurredAt;
      const known = visited.get(externalSessionId);
      let sessionId = known?.id;
      if (!known || (workingDirectory && !known.directory)) {
        const existing = tx
          .select()
          .from(sessions)
          .where(
            and(eq(sessions.agentId, agentId), eq(sessions.externalSessionId, externalSessionId)),
          )
          .get();
        const directory = existing?.workingDirectory ?? workingDirectory;
        let projectId = existing?.projectId;
        if (directory && !projectId) {
          const directoryKey = normalize(directory);
          tx.insert(projects)
            .values({
              workingDirectory: directory,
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
        const parentExternalSessionId = existing?.parentExternalSessionId ?? session.parent;
        const parentSessionId = parentExternalSessionId
          ? tx
              .select({ id: sessions.id })
              .from(sessions)
              .where(
                and(
                  eq(sessions.agentId, agentId),
                  eq(sessions.externalSessionId, parentExternalSessionId),
                ),
              )
              .get()?.id
          : undefined;
        const values = {
          workingDirectory: directory,
          projectId,
          parentExternalSessionId,
          parentSessionId,
        };
        if (existing) {
          sessionId = existing.id;
          tx.update(sessions)
            .set({ ...values, updatedAt: now })
            .where(eq(sessions.id, sessionId))
            .run();
        } else {
          sessionId = tx
            .insert(sessions)
            .values({ agentId, externalSessionId, ...values })
            .returning({ id: sessions.id })
            .get().id;
          counts.sessions++;
        }
        visited.set(externalSessionId, { id: sessionId, directory: directory ?? null });
        tx.update(sessions)
          .set({ parentSessionId: sessionId })
          .where(
            and(
              eq(sessions.agentId, agentId),
              eq(sessions.parentExternalSessionId, externalSessionId),
            ),
          )
          .run();
      }
      if (!sessionId) throw new Error("WRITE_FAILED");
      const original = visited.get(externalSessionId)?.directory;
      if (
        original &&
        workingDirectory &&
        normalize(original) !== normalize(workingDirectory) &&
        !changed.has(externalSessionId)
      ) {
        report("PROJECT_CHANGED");
        changed.add(externalSessionId);
      }
      if (at !== null)
        tx.update(sessions)
          .set({
            startedAt: sql`min(coalesce(started_at, ${at}), ${at})`,
            lastActivityAt: sql`max(coalesce(last_activity_at, ${at}), ${at})`,
          })
          .where(eq(sessions.id, sessionId))
          .run();
      let turnId: string | undefined;
      if (turn) {
        const times = {
          startedAt: turn.started ? at : undefined,
          endedAt: turn.outcome ? at : undefined,
          outcome: turn.outcome,
        };
        turnId = tx
          .insert(turns)
          .values({ sessionId, turnKey: turn.key, externalTurnId: turn.key, ...times })
          .onConflictDoUpdate({
            target: [turns.sessionId, turns.turnKey],
            set: {
              externalTurnId: turn.key,
              outcome: turn.outcome ? sql`coalesce(outcome,${turn.outcome})` : undefined,
              startedAt:
                turn.started && at !== null
                  ? sql`case when ended_at is null or ended_at >= ${at} then coalesce(started_at,${at}) else started_at end`
                  : undefined,
              endedAt:
                turn.outcome && at !== null
                  ? sql`case when started_at is null or started_at <= ${at} then coalesce(ended_at,${at}) else ended_at end`
                  : undefined,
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
              firstSeenAt:
                at === null ? undefined : sql`min(coalesce(first_seen_at, ${at}), ${at})`,
              lastSeenAt: at === null ? undefined : sql`max(coalesce(last_seen_at, ${at}), ${at})`,
              updatedAt: now,
            },
          })
          .returning({ id: models.id })
          .get().id;
      }
      const fact = {
        agentId,
        sessionId,
        turnId: turnId ?? null,
        modelId: modelId ?? null,
        eventKey,
        occurredAt: at,
        reasoningEffort: activity.effort ?? null,
      };
      const event = {
        ...fact,
        eventType: activity.type,
        toolName: activity.toolName,
        toolCallId: activity.toolCallId,
        status: activity.status,
        relatedExternalSessionId: activity.relatedExternalSessionId,
        sourceOrder: offset,
      };
      const inserted = tx
        .insert(activityEvents)
        .values(event)
        .onConflictDoNothing()
        .returning({ id: activityEvents.id })
        .get();
      if (inserted) counts.events++;
      if (usage && usageKey) {
        if (turnId && divergent.has(turnId)) continue;
        if (
          agentId === "claude-code" &&
          tx
            .select()
            .from(usageConflicts)
            .where(and(eq(usageConflicts.agentId, agentId), eq(usageConflicts.eventKey, usageKey)))
            .get()
        ) {
          report("USAGE_CONFLICT");
          continue;
        }
        const values = { ...fact, eventKey: usageKey, ...usage };
        const prior = tx
          .select()
          .from(tokenUsages)
          .where(and(eq(tokenUsages.agentId, agentId), eq(tokenUsages.eventKey, usageKey)))
          .get();
        if (prior) {
          if (prior.sessionId !== sessionId || !sameUsage(usage, prior)) {
            report("USAGE_CONFLICT");
            if (agentId === "claude-code") rejectRequest(usageKey);
            if (agentId === "codex" && turnId) divergent.add(turnId);
          }
          continue;
        }
        tx.insert(tokenUsages).values(values).run();
      }
    }
    // Retire only observations reproduced by this file. The replacements and
    // checkpoint roll back together if anything in this transaction fails.
    const legacy = reconciliation.legacy;
    if (legacy) {
      for (const [table, keys] of [
        [activityEvents, legacy.events],
        [tokenUsages, legacy.usages],
      ] as const) {
        if (!keys.size) continue;
        const entries = JSON.stringify(Object.fromEntries(keys));
        const covered =
          agentId === "codex"
            ? sql`(${table.eventKey},${table.occurredAt}) in (select key, value from json_each(${entries}))`
            : sql`${table.eventKey} in (select key from json_each(${entries}))`;
        tx.delete(table)
          .where(
            and(
              eq(table.agentId, agentId),
              covered,
              allowed
                ? sql`${table.sessionId} in (select id from sessions where external_session_id in (select value from json_each(${JSON.stringify([...allowed])})))`
                : undefined,
            ),
          )
          .run();
      }
    }

    return counts;
  }
}
