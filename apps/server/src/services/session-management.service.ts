import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { sessions, projects, type DashboardDatabase } from "../db/index.ts";
import { SessionTree, type Writer } from "../repositories/session-tree.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";
import { agentIds } from "../types/onboarding.dto.ts";
import type { ExcludedQuery, ReimportRequest } from "../types/session-management.dto.ts";
import type { SyncService } from "./sync.service.ts";
import { pagination } from "./dashboard/pagination.ts";
import { replay } from "./ingestion/replay.ts";

function resolve(tx: Writer, id: string) {
  const target = tx
    .select({
      agentId: sessions.agentId,
      key: sessions.externalSessionId,
      projectName: projects.name,
    })
    .from(sessions)
    .leftJoin(projects, eq(projects.id, sessions.projectId))
    .where(eq(sessions.id, id))
    .get();
  if (!target) throw new HttpException(404, "Session unavailable", "SESSION_NOT_FOUND");
  const { agentId, key, projectName } = target;
  const tree = SessionTree.forManagement(tx, agentId);
  const branch = tree.branch(key);
  if (tree.check(key).blockedReason || [...branch].some((k) => tree.conflicts.has(k)))
    throw new HttpException(409, "Unsafe relationship", "RELATION_CONFLICT");
  const active = new Set([...branch].filter((k) => tree.active.has(k)));
  const revision = createHash("sha256")
    .update(
      JSON.stringify(
        [...branch]
          .sort()
          .map((k) => [
            k,
            tree.active.get(k),
            tree.parent.get(k),
            tree.excluded.get(k)?.rootExternalSessionId,
          ]),
      ),
    )
    .digest("hex");
  const preview = {
    id,
    agentId,
    externalSessionId: key,
    projectName,
    parentExternalSessionId: tree.parent.get(key) ?? null,
    directChildren: [...active].filter((k) => tree.parent.get(k) === key).length,
    descendants: active.size - 1,
    totalSessions: active.size,
    revision,
  };
  return { tree, branch, preview };
}

export class SessionManagementService {
  readonly db: DashboardDatabase;
  readonly sync: SyncService;
  constructor(db: DashboardDatabase, sync: SyncService) {
    this.db = db;
    this.sync = sync;
  }
  preview(id: string) {
    return this.db.transaction((tx) => resolve(tx, id).preview);
  }
  excluded(query: ExcludedQuery) {
    return this.db.transaction((tx) => {
      const enabled = new Set(this.sync.ingestion.repository.activeSources().map((s) => s.agentId));
      const rows = agentIds
        .filter((agent) => !query.agent || agent === query.agent)
        .flatMap((agent) => {
          const tree = SessionTree.forManagement(tx, agent);
          return [...tree.excluded.values()]
            .filter((r) => r.externalSessionId.toLowerCase().includes(query.query.toLowerCase()))
            .map((row) => {
              const { blockedReason: reason, blockingAncestorId } = tree.check(
                row.externalSessionId,
              );
              const blockedReason = reason ?? (enabled.has(agent) ? null : "SOURCE_DISABLED");
              return {
                ...row,
                parentExternalSessionId: tree.parent.get(row.externalSessionId) ?? null,
                exclusionType:
                  row.externalSessionId === row.rootExternalSessionId ? "direct" : "inherited",
                canReimport: !blockedReason,
                blockedReason,
                blockingAncestorId,
              };
            });
        })
        .sort(
          (a, b) =>
            b.excludedAt - a.excludedAt ||
            a.agentId.localeCompare(b.agentId) ||
            a.externalSessionId.localeCompare(b.externalSessionId),
        );
      const start = (query.page - 1) * query.limit;
      return {
        items: rows.slice(start, start + query.limit),
        pagination: pagination(query, rows.length),
      };
    });
  }
  private async write<T>(code: string, operation: () => T | Promise<T>) {
    try {
      return await this.sync.write(operation);
    } catch (error) {
      if (error instanceof HttpException || getDatabaseErrorResponse(error)?.status === 503)
        throw error;
      throw new HttpException(500, "Session operation failed", code);
    }
  }
  delete(id: string, revision: string) {
    return this.write("DELETE_FAILED", () =>
      this.db.transaction(
        (tx) => {
          const { tree, branch, preview } = resolve(tx, id);
          if (preview.revision !== revision)
            throw new HttpException(409, "Session branch changed", "DELETION_PREVIEW_CHANGED");
          const excludedAt = Date.now();
          const { agentId, externalSessionId, descendants, totalSessions } = preview;
          const before = tree.excluded.size;
          for (const key of branch) tree.exclude(tx, key, externalSessionId, excludedAt);
          tree.remove(tx, branch);
          return {
            agentId,
            externalSessionId,
            deletedSessions: totalSessions,
            deletedDescendants: descendants,
            excludedSessions: tree.excluded.size - before,
            excludedAt,
          };
        },
        { behavior: "immediate" },
      ),
    );
  }
  reimport(request: ReimportRequest) {
    return this.write("REIMPORT_FAILED", async () => {
      const result = await replay(this.db, this.sync.ingestion, request);
      this.sync.refresh();
      return result;
    });
  }
}
