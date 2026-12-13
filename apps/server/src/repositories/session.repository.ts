import {
  desc,
  inArray,
  count,
  and,
  eq,
  gte,
  lt,
  isNull,
  or,
  sql,
  notExists,
  type SQL,
} from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import {
  sessions as s,
  projects as p,
  models as m,
  activityEvents as e,
  tokenUsages as u,
  turns as t,
  usageConflicts as c,
  type DashboardDatabase,
} from "../db/index.ts";
import type { Period } from "../services/dashboard/period.ts";

import type { TimelineQuery, TurnsQuery } from "../types/session.dto.ts";
import type { Usage } from "../services/dashboard/metrics.ts";

export const tokenFields = {
  inputTokens: u.inputTokens,
  outputTokens: u.outputTokens,
  cacheReadTokens: u.cacheReadTokens,
  cacheWriteTokens: u.cacheWriteTokens,
  reasoningTokens: u.reasoningTokens,
};
export function factPeriod(occurredAt: SQLiteColumn, bounds: Period, includeUnplaced = true) {
  if (!bounds) return;
  const window = and(
    gte(occurredAt, Math.max(0, bounds.start)),
    lt(occurredAt, Math.max(0, bounds.end)),
  );
  return includeUnplaced ? or(isNull(occurredAt), window) : window;
}
type TimelineRow = Usage & {
  id: string;
  type: typeof e.$inferSelect.eventType | "token_usage";
  occurredAt: bigint | null;
  turnId: string | null;
  externalTurnId: string | null;
  model: string | null;
  reasoningEffort: string | null;
  toolName: string | null;
  status: typeof e.$inferSelect.status;
  related: string | null;
};

export class SessionRepository {
  protected readonly db: DashboardDatabase;
  constructor(db: DashboardDatabase) {
    this.db = db;
  }
  snapshot<T>(read: () => T) {
    return this.db.transaction(() => read());
  }

  protected validUsage() {
    return notExists(
      this.db
        .select({ key: c.eventKey })
        .from(c)
        .where(and(eq(c.agentId, u.agentId), eq(c.eventKey, u.eventKey))),
    );
  }
  read(agent: string | undefined, bounds: Period, id?: string) {
    return { ...this.history(agent, id), ...this.facts(agent, bounds, id) };
  }

  protected history(agent: string | undefined, id?: string, includeDirectory = false) {
    const db = this.db;
    const scope = (table: typeof e | typeof u) =>
      and(agent ? eq(table.agentId, agent) : undefined, id ? eq(table.sessionId, id) : undefined);
    const valid = this.validUsage();
    const sessions = db
      .select({
        id: s.id,
        externalId: s.externalSessionId,
        agentId: s.agentId,
        ...(includeDirectory && { directory: s.workingDirectory }),
        startedAt: s.startedAt,
        lastActivityAt: s.lastActivityAt,
        project: { id: p.id, name: p.name, directory: p.workingDirectory },
      })
      .from(s)
      .leftJoin(p, eq(s.projectId, p.id))
      .where(and(agent ? eq(s.agentId, agent) : undefined, id ? eq(s.id, id) : undefined))
      .all();
    // Status uses all activity on open turns, independent of the historical period.
    const activity = (table: typeof e | typeof u, where?: SQL) =>
      db
        .select({
          turnId: table.turnId,
          at: sql<number | null>`max(${table.occurredAt})`
            .mapWith(Number)
            .as(table === e ? "event_at" : "usage_at"),
        })
        .from(table)
        .innerJoin(t, eq(t.id, table.turnId))
        .where(and(scope(table), isNull(t.endedAt), where))
        .groupBy(table.turnId)
        .as(table === e ? "last_event" : "last_usage");
    const eventsAt = activity(e),
      usageAt = activity(u, valid);
    const turns = db
      .select({
        id: t.id,
        externalId: t.externalTurnId,
        sessionId: t.sessionId,
        startedAt: t.startedAt,
        endedAt: t.endedAt,
        outcome: t.outcome,
        event: eventsAt.at,
        usage: usageAt.at,
      })
      .from(t)
      .innerJoin(s, eq(t.sessionId, s.id))
      .leftJoin(eventsAt, eq(eventsAt.turnId, t.id))
      .leftJoin(usageAt, eq(usageAt.turnId, t.id))
      .where(and(agent ? eq(s.agentId, agent) : undefined, id ? eq(s.id, id) : undefined))
      .all();
    const models = this.models(agent);
    const hasHistory = !!sessions.length || !!db.select({ id: s.id }).from(s).limit(1).get();
    return { sessions, turns, models, hasHistory };
  }
  facts(agent: string | undefined, bounds: Period, id?: string) {
    const db = this.db;
    const scope = (table: typeof e | typeof u) =>
      and(agent ? eq(table.agentId, agent) : undefined, id ? eq(table.sessionId, id) : undefined);
    // Group repeated activities before transferring them out of SQLite. Keep
    // missing times separate, and retain both edges for All time and sorting.
    const callName = sql<
      string | null
    >`case when ${e.eventType} = 'tool_called' then ${e.toolName} end`;
    const events = db
      .select({
        sessionId: e.sessionId,
        turnId: e.turnId,
        at: sql<number | null>`max(${e.occurredAt})`.mapWith(Number),
        first: sql<number | null>`min(${e.occurredAt})`.mapWith(Number),
        modelId: e.modelId,
        effort: e.reasoningEffort,
        calls: sql<number>`count(*) filter(where ${e.eventType} = 'tool_called')`.mapWith(Number),
        errors: sql<number>`count(*) filter(where ${e.eventType} = 'error')`.mapWith(Number),
        tool: callName,
      })
      .from(e)
      .where(and(scope(e), factPeriod(e.occurredAt, bounds)))
      .groupBy(e.sessionId, e.turnId, e.modelId, e.reasoningEffort, callName, isNull(e.occurredAt))
      .all();
    const usage = db
      .select({
        id: u.id,
        sessionId: u.sessionId,
        turnId: u.turnId,
        at: u.occurredAt,
        modelId: u.modelId,
        effort: u.reasoningEffort,
        ...tokenFields,
      })
      .from(u)
      .where(and(scope(u), factPeriod(u.occurredAt, bounds), this.validUsage()))
      .all();
    return { events, usage };
  }
  session(id: string) {
    return this.db
      .select({
        agent: s.agentId,
        directory: s.workingDirectory,
        parentId: s.parentSessionId,
        externalParent: s.parentExternalSessionId,
      })
      .from(s)
      .where(eq(s.id, id))
      .get();
  }

  ownsTurn(id: string, turnId: string) {
    return !!this.db
      .select({ id: t.id })
      .from(t)
      .where(and(eq(t.sessionId, id), eq(t.id, turnId)))
      .get();
  }

  descendants(id: string, agent: string) {
    // UNION deduplicates the recursive frontier, including cycles back to the root.
    const ids = this.db.all<{ id: string }>(sql`
      with recursive branch(id) as (
        select ${id}
        union
        select child.id from sessions child join branch on child.parent_session_id = branch.id
        where child.agent_id = ${agent}
      ) select id from branch where id <> ${id}`);
    const usage = ids.length
      ? this.db
          .select({ ...tokenFields, modelId: u.modelId, at: u.occurredAt })
          .from(u)
          .where(
            and(
              eq(u.agentId, agent),
              this.validUsage(),
              sql`${u.sessionId} in (select value from json_each(${JSON.stringify(ids.map((row) => row.id))}))`,
            ),
          )
          .all()
      : [];
    return { count: ids.length, usage };
  }

  private references(agent: string, condition: SQL) {
    const sessions = this.db
      .select({
        id: s.id,
        externalId: s.externalSessionId,
        lastActivityAt: s.lastActivityAt,
      })
      .from(s)
      .where(and(eq(s.agentId, agent), condition))
      .orderBy(desc(s.lastActivityAt), s.id)
      .all();
    if (!sessions.length) return { sessions, turns: [] };
    const turns = this.db
      .select({
        sessionId: t.sessionId,
        startedAt: t.startedAt,
        endedAt: t.endedAt,
        outcome: t.outcome,
        event: sql<
          number | null
        >`(select max(occurred_at) from activity_events where turn_id = turns.id and session_id = turns.session_id)`.mapWith(
          Number,
        ),
        usage: sql<
          number | null
        >`(select max(occurred_at) from token_usages where turn_id = turns.id and session_id = turns.session_id and ${this.validUsage()})`.mapWith(
          Number,
        ),
      })
      .from(t)
      .where(
        sql`${t.sessionId} in (select value from json_each(${JSON.stringify(sessions.map((row) => row.id))}))`,
      )
      .all();
    return { sessions, turns };
  }

  family(agent: string, id: string, parentId: string | null) {
    return this.references(
      agent,
      or(eq(s.parentSessionId, id), parentId ? eq(s.id, parentId) : undefined)!,
    );
  }

  related(agent: string, externalIds: string[]) {
    return this.references(agent, inArray(s.externalSessionId, externalIds));
  }

  tools(id: string) {
    return this.db
      .select({
        type: e.eventType,
        name: e.toolName,
        callId: e.toolCallId,
        turnId: e.turnId,
        status: e.status,
      })
      .from(e)
      .where(and(eq(e.sessionId, id), inArray(e.eventType, ["tool_called", "tool_result"])))
      .all();
  }

  turns(id: string, { page, limit }: TurnsQuery) {
    const total = this.db.select({ n: count() }).from(t).where(eq(t.sessionId, id)).get()!.n;
    const turns = this.db
      .select({
        id: t.id,
        externalId: t.externalTurnId,
        startedAt: t.startedAt,
        endedAt: t.endedAt,
        outcome: t.outcome,
      })
      .from(t)
      .where(eq(t.sessionId, id))
      .orderBy(desc(t.startedAt), t.id)
      .limit(limit)
      .offset((page - 1) * limit)
      .all();
    const ids = turns.map((row) => row.id);
    const events = this.db
      .select({
        turnId: e.turnId,
        model: m.displayName,
        effort: e.reasoningEffort,
        calls: sql<number>`count(*) filter(where ${e.eventType} = 'tool_called')`.mapWith(Number),
      })
      .from(e)
      .leftJoin(m, eq(m.id, e.modelId))
      .where(and(eq(e.sessionId, id), inArray(e.turnId, ids)))
      .groupBy(e.turnId, m.displayName, e.reasoningEffort)
      .all();
    const usage = this.db
      .select({ turnId: u.turnId, model: m.displayName, effort: u.reasoningEffort, ...tokenFields })
      .from(u)
      .leftJoin(m, eq(m.id, u.modelId))
      .where(and(eq(u.sessionId, id), inArray(u.turnId, ids), this.validUsage()))
      .all();
    return { total, turns, events, usage };
  }

  timeline(id: string, { page, limit, turnId, view }: TimelineQuery) {
    const events = and(
      eq(e.sessionId, id),
      turnId ? eq(e.turnId, turnId) : undefined,
      view === "models" ? inArray(e.eventType, ["model_activity", "model_changed"]) : undefined,
    );
    const usage = and(
      eq(u.sessionId, id),
      turnId ? eq(u.turnId, turnId) : undefined,
      this.validUsage(),
    );
    const total =
      this.db.select({ n: count() }).from(e).where(events).get()!.n +
      this.db.select({ n: count() }).from(u).where(usage).get()!.n;
    // Page the narrow union before resolving metadata. Usage rows have no source offset.
    const rows = this.db.all<TimelineRow>(sql`
      with page as (
        select id, occurred_at, source_order, event_type as type from activity_events where ${events}
        union all
        select id, occurred_at, null, 'token_usage' from token_usages where ${usage}
        order by occurred_at desc, source_order desc, type, id
        limit ${limit} offset ${(page - 1) * limit}
      )
      select page.id, page.type, page.occurred_at as occurredAt,
        coalesce(a.turn_id, u.turn_id) as turnId, t.external_turn_id as externalTurnId,
        m.display_name as model, coalesce(a.reasoning_effort,u.reasoning_effort) as reasoningEffort,
        coalesce(a.tool_name, case when a.event_type = 'tool_result' then (
          select case when count(*) = 1 then max(call.tool_name) end
          from activity_events call
          where call.session_id = a.session_id and call.tool_call_id = a.tool_call_id
            and call.event_type = 'tool_called'
            and (call.turn_id = a.turn_id or call.turn_id is null or a.turn_id is null)
        ) end) as toolName, a.status, a.related_external_session_id as related,
        u.input_tokens as inputTokens, u.output_tokens as outputTokens,
        u.cache_read_tokens as cacheReadTokens, u.cache_write_tokens as cacheWriteTokens,
        u.reasoning_tokens as reasoningTokens
      from page
      left join activity_events a on page.type <> 'token_usage' and a.id = page.id
      left join token_usages u on page.type = 'token_usage' and u.id = page.id
      left join turns t on t.id = coalesce(a.turn_id,u.turn_id) and t.session_id = ${id}
      left join models m on m.id = coalesce(a.model_id,u.model_id)
      order by page.occurred_at desc, page.source_order desc, page.type, page.id`);
    return { total, rows };
  }
  protected models(agent?: string) {
    return this.db
      .select({ id: m.id, name: m.displayName, agentId: m.agentId })
      .from(m)
      .where(agent ? eq(m.agentId, agent) : undefined)
      .orderBy(m.displayName, m.agentId, m.id)
      .all();
  }
}
export type History = ReturnType<SessionRepository["read"]>;
