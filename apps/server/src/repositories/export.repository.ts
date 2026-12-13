import { and, eq, exists, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import {
  activityEvents as e,
  models as m,
  projects as p,
  sessions as s,
  turns as t,
} from "../db/index.ts";
import { matchesSession, withStatus } from "../services/dashboard/filters.ts";
import type { Period } from "../services/dashboard/period.ts";
import type { ExportQuery } from "../types/export.dto.ts";
import { factPeriod, SessionRepository } from "./session.repository.ts";

type ActivityRow = [
  agent: string,
  externalId: string,
  directory: string | null,
  sessionId: string,
  projectId: string | null,
  at: bigint | null,
  turn: string | null,
  type: string,
  tool: string | null,
  model: string | null,
  child: string | null,
];

export class ExportRepository extends SessionRepository {
  get databasePath() {
    return this.db.$client.name;
  }

  readHistory(agent: string | undefined, bounds: Period) {
    return { ...this.history(agent, undefined, true), ...this.facts(agent, bounds) };
  }

  *readActivity(q: ExportQuery, bounds: Period, now: number) {
    const { agent } = q;
    const status = q.status.length
      ? new Map(withStatus(this.history(agent), now).map(({ id, status }) => [id, status]))
      : undefined;
    const toolCall = alias(e, "tool_call");
    const tool = q.tool.length
      ? exists(
          this.db
            .select({ id: toolCall.id })
            .from(toolCall)
            .where(
              and(
                eq(toolCall.sessionId, e.sessionId),
                eq(toolCall.turnId, e.turnId),
                eq(toolCall.eventType, "tool_called"),
                inArray(sql`coalesce(${toolCall.toolName}, 'unknown')`, q.tool),
                factPeriod(toolCall.occurredAt, bounds, false),
              ),
            ),
        )
      : undefined;

    const statement = this.db
      .select({
        agent: e.agentId,
        externalId: s.externalSessionId,
        directory: sql`coalesce(${s.workingDirectory}, ${p.workingDirectory})`,
        sessionId: s.id,
        projectId: p.id,
        at: e.occurredAt,
        turn: t.externalTurnId,
        type: e.eventType,
        tool: e.toolName,
        model: m.displayName,
        child: e.relatedExternalSessionId,
      })
      .from(e)
      .innerJoin(s, eq(s.id, e.sessionId))
      .leftJoin(t, eq(t.id, e.turnId))
      .leftJoin(m, eq(m.id, e.modelId))
      .leftJoin(p, eq(p.id, s.projectId))
      .where(
        and(
          agent ? eq(e.agentId, agent) : undefined,
          factPeriod(e.occurredAt, bounds, false),
          tool,
          q.model.length ? inArray(sql`coalesce(${e.modelId}, 'unknown')`, q.model) : undefined,
          q.effort.length
            ? inArray(sql`coalesce(${e.reasoningEffort}, 'unknown')`, q.effort)
            : undefined,
        ),
      )
      .orderBy(sql`${e.occurredAt} asc nulls last`, e.id)
      .toSQL();
    const search = q.query.toLowerCase();
    const rows = this.db.$client.prepare<unknown[], ActivityRow>(statement.sql).raw();
    for (const [
      agent,
      externalId,
      directory,
      sessionId,
      projectId,
      at,
      turn,
      type,
      tool,
      model,
      child,
    ] of rows.iterate(...statement.params)) {
      if (
        matchesSession({ externalId, projectId, status: status?.get(sessionId) ?? null }, q, search)
      ) {
        yield [
          agent,
          externalId,
          directory,
          at === null ? null : Number(at),
          turn,
          type,
          tool,
          model,
          child,
        ] as const;
      }
    }
  }
}
