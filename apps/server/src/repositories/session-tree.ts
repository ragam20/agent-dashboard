import { and, eq, sql } from "drizzle-orm";
import { sessions, excludedSessions, activityEvents, type DashboardDatabase } from "../db/index.ts";
import { headerParents, type Header } from "../services/ingestion/codex.ts";
import type { Report, ParsedRecord, Row } from "../types/ingestion.ts";
export type Writer = Parameters<Parameters<DashboardDatabase["transaction"]>[0]>[0];
type Exclusion = typeof excludedSessions.$inferSelect;
export class SessionTree {
  readonly active = new Map<string, string>();
  readonly excluded = new Map<string, Exclusion>();
  readonly parent = new Map<string, string>();
  readonly children = new Map<string, Set<string>>();
  readonly conflicts = new Set<string>();
  readonly agentId: string;
  constructor(tx: Writer, agentId: string) {
    this.agentId = agentId;
    const rows = tx
      .select({
        id: sessions.id,
        key: sessions.externalSessionId,
        parent: sessions.parentSessionId,
        external: sessions.parentExternalSessionId,
      })
      .from(sessions)
      .where(eq(sessions.agentId, agentId))
      .all();
    const keys = new Map(rows.map((r) => [r.id, r.key]));
    for (const row of rows) {
      this.active.set(row.key, row.id);
      if (row.parent) this.link(row.key, keys.get(row.parent));
      this.link(row.key, row.external);
    }
    for (const row of tx
      .select()
      .from(excludedSessions)
      .where(eq(excludedSessions.agentId, agentId))
      .all()) {
      this.excluded.set(row.externalSessionId, row);
      this.link(row.externalSessionId, row.parentExternalSessionId);
    }
    if (agentId === "codex") {
      for (const row of tx
        .select({
          session: activityEvents.sessionId,
          child: activityEvents.relatedExternalSessionId,
        })
        .from(activityEvents)
        .where(
          and(
            eq(activityEvents.agentId, agentId),
            eq(activityEvents.eventType, "subagent_started"),
          ),
        )
        .all()) {
        if (row.child) this.link(row.child, keys.get(row.session));
      }
    }
  }
  // Management operations must honor unresolved evidence from previous source directories too.
  static forManagement(tx: Writer, agentId: string) {
    const tree = new SessionTree(tx, agentId);
    if (agentId !== "codex") return tree;
    const rows = tx.all<{ checkpoint: string; id: string; payload: string }>(sql`
      select c.id as checkpoint,json_extract(c.parser_state,'$.externalSessionId') as id,
        json_extract(o.value,'$.payload') as payload
      from ingestion_checkpoints c join agent_sources s on s.id=c.agent_source_id,
        json_each(c.resume,'$.observations') o
      where s.agent_id=${agentId} and json_extract(c.diagnostics,'$.RELATION_CONFLICT')>0
        and json_extract(o.value,'$.type')='session_meta'
        and json_extract(c.parser_state,'$.externalSessionId') is not null
      order by c.id,o.key
    `);
    const headers = new Map<string, Header>();
    for (const row of rows) {
      const header = headers.get(row.checkpoint) ?? { id: row.id };
      headers.set(row.checkpoint, header);
      tree.conflicts.add(row.id);
      for (const parent of headerParents(header, JSON.parse(row.payload) as Row))
        tree.link(row.id, parent);
    }
    return tree;
  }
  observe(batch: Iterable<ParsedRecord>) {
    for (const { session, activity } of batch) {
      this.link(session.externalSessionId, session.parent);
      if (activity.type === "subagent_started" && activity.relatedExternalSessionId)
        this.link(activity.relatedExternalSessionId, session.externalSessionId);
    }
  }
  link(child: string, parent?: string | null) {
    if (!parent) return;
    const existing = this.parent.get(child);
    if (existing && existing !== parent) this.conflicts.add(child);
    else this.parent.set(child, parent);
    const children = this.children.get(parent) ?? new Set<string>();
    children.add(child);
    this.children.set(parent, children);
  }
  check(id: string) {
    const seen = new Set<string>();
    let ancestor: string | null = null;
    for (let key: string | undefined = id; key; key = this.parent.get(key)) {
      if (this.conflicts.has(key) || seen.has(key))
        return { blockedReason: "RELATION_CONFLICT", blockingAncestorId: null } as const;
      seen.add(key);
      if (key !== id && this.excluded.has(key)) ancestor = key;
    }
    return {
      blockedReason: ancestor ? "ANCESTOR_EXCLUDED" : null,
      blockingAncestorId: ancestor,
    } as const;
  }
  branch(root: string) {
    const ids = new Set([root]);
    for (const id of ids) for (const child of this.children.get(id) ?? []) ids.add(child);
    return ids;
  }
  exclude(tx: Writer, id: string, root: string, at: number) {
    const existing = this.excluded.get(id);
    if (existing) {
      const parent = this.parent.get(id);
      if (parent && !existing.parentExternalSessionId) {
        tx.update(excludedSessions)
          .set({ parentExternalSessionId: parent })
          .where(
            and(
              eq(excludedSessions.agentId, this.agentId),
              eq(excludedSessions.externalSessionId, id),
            ),
          )
          .run();
        existing.parentExternalSessionId = parent;
      }
      return;
    }
    const row = {
      agentId: this.agentId,
      externalSessionId: id,
      parentExternalSessionId: this.parent.get(id) ?? null,
      rootExternalSessionId: root,
      excludedAt: at,
    };
    tx.insert(excludedSessions).values(row).onConflictDoNothing().run();
    this.excluded.set(id, row);
  }
  remove(tx: Writer, ids: Set<string>) {
    // Delete leaves first so deep branches do not exhaust SQLite's cascade depth.
    for (const key of [...ids].reverse()) {
      const id = this.active.get(key);
      if (id) tx.delete(sessions).where(eq(sessions.id, id)).run();
    }
  }
  propagate(tx: Writer, report: Report, scope?: Set<string>) {
    const now = Date.now();
    const remove = new Set<string>();
    for (const [id, row] of this.excluded) {
      if (scope && !scope.has(id)) continue;
      if (this.check(id).blockedReason === "RELATION_CONFLICT") continue;
      this.exclude(tx, id, row.rootExternalSessionId, now);
      for (const child of this.children.get(id) ?? []) {
        if (this.excluded.has(child)) continue;
        const branch = this.branch(child);
        if ([...branch].some((key) => this.conflicts.has(key))) {
          report("RELATION_CONFLICT");
          continue;
        }
        this.exclude(tx, child, row.rootExternalSessionId, now);
        remove.add(child);
      }
    }
    this.remove(tx, remove);
  }
}
