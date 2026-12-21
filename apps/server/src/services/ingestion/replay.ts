import Database from "better-sqlite3";
import { serialize, deserialize } from "node:v8";
import { realpathSync, statSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { excludedSessions, sessions, type DashboardDatabase } from "../../db/index.ts";
import { SessionTree } from "../../repositories/session-tree.ts";
import { HttpException } from "../../exceptions/http.exception.ts";
import type { Diagnostics, ParsedRecord, Reconciliation, Report } from "../../types/ingestion.ts";
import type { ReimportRequest } from "../../types/session-management.dto.ts";
import type { IngestionService } from "../ingestion.service.ts";
import { fileIssue } from "./files.ts";
import { snapshot } from "./gemini.ts";
import { identity, type Input } from "./input.ts";

function fail(code: string): never {
  throw new HttpException(
    code === "SOURCE_NOT_FOUND" ? 404 : 409,
    "Session could not be reimported",
    code,
  );
}
function verify(root: string, directory: string, inputs: Input[]) {
  try {
    if (realpathSync(directory) !== root) fail("OUTSIDE_SOURCE");
    for (const { path, info, snapshotId } of inputs) {
      if (realpathSync(path) !== path) fail("OUTSIDE_SOURCE");
      const current = statSync(path, { bigint: true });
      if (current.nlink > 1n) fail("OUTSIDE_SOURCE");
      if (
        (snapshotId && snapshot(path, current).identity !== snapshotId) ||
        identity(current) !== identity(info) ||
        current.size < info.size ||
        (current.size === info.size && current.mtimeNs !== info.mtimeNs)
      )
        fail("SOURCE_CHANGED");
    }
  } catch (error) {
    if (error instanceof HttpException) throw error;
    fail("SOURCE_CHANGED");
  }
}

function plan(
  tree: SessionTree,
  target: string,
  available: Set<string>,
  seen: Set<string>,
  diagnostics: Diagnostics,
) {
  const blocked = tree.check(target).blockedReason;
  if (blocked) fail(blocked);
  const root = tree.excluded.get(target)?.rootExternalSessionId ?? target;
  const branch = tree.branch(target);
  const allowed = new Set<string>();
  const independent = new Set<string>();
  const unresolved: { externalSessionId: string; reason: string }[] = [];
  let missingSessions = 0,
    blockedDescendants = 0,
    alreadyActiveSessions = 0;
  const now = Date.now();
  for (const id of branch) {
    const parent = tree.parent.get(id);
    const exclusion = tree.excluded.get(id);
    if (
      id !== target &&
      ((parent && independent.has(parent)) ||
        (exclusion &&
          (exclusion.rootExternalSessionId !== root || exclusion.rootExternalSessionId === id)))
    ) {
      independent.add(id);
      continue;
    }
    let reason: string | undefined;
    if (tree.conflicts.has(id)) reason = "RELATION_CONFLICT";
    else if (id !== target && (!parent || !allowed.has(parent))) {
      reason = "ANCESTOR_EXCLUDED";
      blockedDescendants++;
    } else if (!available.has(id)) {
      reason = seen.has(id)
        ? "INCOMPLETE_SOURCE"
        : diagnostics.OUTSIDE_SOURCE
          ? "OUTSIDE_SOURCE"
          : diagnostics.FILE_UNAVAILABLE || diagnostics.SOURCE_UNAVAILABLE
            ? "SOURCE_UNREADABLE"
            : "SOURCE_NOT_FOUND";
      if (reason !== "INCOMPLETE_SOURCE") missingSessions++;
    }
    if (reason) {
      if (id === target) fail(reason);
      unresolved.push({ externalSessionId: id, reason });
    } else {
      allowed.add(id);
      if (tree.active.has(id)) alreadyActiveSessions++;
    }
  }
  return {
    branch,
    root,
    now,
    allowed,
    independent,
    unresolved,
    missingSessions,
    blockedDescendants,
    alreadyActiveSessions,
  };
}

export async function replay(
  db: DashboardDatabase,
  ingestion: IngestionService,
  request: ReimportRequest,
) {
  const { agentId, externalSessionId: target } = request;
  const repo = ingestion.repository;
  const source = repo.activeSources().find((s) => s.agentId === agentId);
  if (!source) fail("SOURCE_DISABLED");
  const blocked = db.transaction(
    (tx) => SessionTree.forManagement(tx, agentId).check(target).blockedReason,
  );
  if (blocked) fail(blocked);
  const diagnostics: Diagnostics = {};
  const report: Report = (code) => {
    diagnostics[code] = (diagnostics[code] ?? 0) + 1;
  };
  const prepared = await ingestion.prepare(source, report, target);
  if (!prepared) fail(diagnostics.OUTSIDE_SOURCE ? "OUTSIDE_SOURCE" : "SOURCE_UNREADABLE");
  const { inputs, index } = prepared;
  const legacy = repo.hasLegacyFacts(agentId);
  // SQLite owns and removes this temporary file. Only normalized records cross the staging boundary.
  const stage = new Database("");
  try {
    stage.exec(
      "CREATE TABLE eligible(id TEXT PRIMARY KEY); CREATE TABLE records(file INTEGER, position INTEGER, session TEXT, data BLOB); CREATE INDEX by_file ON records(file,session); BEGIN",
    );
    const insert = stage.prepare("INSERT INTO records VALUES (?,?,?,?)");
    const select = stage.prepare<[number], { data: Buffer }>(
      "SELECT data FROM records WHERE file=? AND session IN (SELECT id FROM eligible) ORDER BY position",
    );
    const files: Reconciliation[] = [];
    const seen = new Set<string>();
    const available = new Set<string>();
    const deferred = new Set<string>();
    const links = new Map<string, Set<string>>();
    function link(child: string, parent?: string) {
      if (!parent) return;
      const parents = links.get(child) ?? new Set<string>();
      parents.add(parent);
      links.set(child, parents);
    }
    for (const input of inputs) {
      try {
        await ingestion.readFile(source, input, index, report, legacy, true, {
          seen,
          deferred,
          append(record, position) {
            const { session, activity } = record;
            available.add(session.externalSessionId);
            link(session.externalSessionId, session.parent);
            if (activity.type === "subagent_started" && activity.relatedExternalSessionId)
              link(activity.relatedExternalSessionId, session.externalSessionId);
            insert.run(files.length, position, session.externalSessionId, serialize(record));
          },
          finish(facts) {
            files.push(facts);
          },
        });
      } catch (error) {
        if (error instanceof Database.SqliteError) throw error;
        const issue = fileIssue(error);
        if (issue === "OUTSIDE_SOURCE") fail(issue);
        verify(source.directoryKey, source.directory, [input]);
        fail("SOURCE_UNREADABLE");
      }
    }
    stage.exec("COMMIT");
    for (const id of deferred) {
      seen.add(id);
      available.delete(id);
    }
    return db.transaction(
      (tx) => {
        const current = repo.activeSources().find((s) => s.id === source.id);
        if (
          !current ||
          current.updatedAt !== source.updatedAt ||
          current.directoryKey !== source.directoryKey
        )
          fail("SOURCE_CHANGED");
        const tree = SessionTree.forManagement(tx, agentId);
        for (const [child, parents] of links)
          for (const parent of parents) tree.link(child, parent);
        for (const file of files)
          for (const key of file.relationConflicts ?? []) tree.conflicts.add(key);
        const {
          branch,
          root,
          now,
          allowed,
          independent,
          unresolved,
          missingSessions,
          blockedDescendants,
          alreadyActiveSessions,
        } = plan(tree, target, available, seen, diagnostics);
        stage
          .prepare("INSERT INTO eligible SELECT value FROM json_each(?)")
          .run(JSON.stringify([...allowed]));
        for (const key of branch) {
          if (allowed.has(key) || tree.active.has(key) || tree.conflicts.has(key)) continue;
          const parent = tree.parent.get(key);
          tree.exclude(
            tx,
            key,
            (parent && tree.excluded.get(parent)?.rootExternalSessionId) || root,
            now,
          );
        }
        function* records(file: number) {
          for (const row of select.iterate(file)) {
            const record = deserialize(row.data) as ParsedRecord;
            if (!allowed.has(record.session.externalSessionId)) continue;
            record.session.parent = tree.parent.get(record.session.externalSessionId);
            yield record;
          }
        }
        for (const [file, reconciliation] of files.entries()) {
          repo.persist(tx, agentId, records(file), report, reconciliation, new Set(), allowed);
        }
        let sessionId = "";
        for (const key of allowed) {
          const saved = tx
            .select({ id: sessions.id })
            .from(sessions)
            .where(and(eq(sessions.agentId, agentId), eq(sessions.externalSessionId, key)))
            .get();
          if (!saved) fail("INCOMPLETE_SOURCE");
          if (key === target) sessionId = saved.id;
          tx.delete(excludedSessions)
            .where(
              and(
                eq(excludedSessions.agentId, agentId),
                eq(excludedSessions.externalSessionId, key),
              ),
            )
            .run();
        }
        // A missing or separately removed parent may have acquired an active child
        // whose relationship was only discovered during this replay.
        for (const id of allowed) tree.excluded.delete(id);
        tree.propagate(tx, report, branch);
        verify(source.directoryKey, source.directory, inputs);
        const restoredSessions = allowed.size - alreadyActiveSessions;
        return {
          ...request,
          sessionId,
          status: unresolved.length ? "partial" : "success",
          restoredSessions,
          restoredDescendants: restoredSessions - (tree.active.has(target) ? 0 : 1),
          alreadyActiveSessions,
          missingSessions,
          blockedDescendants,
          independentlyExcluded: independent.size,
          remainingExcluded: [...branch].filter((k) => !allowed.has(k) && tree.excluded.has(k))
            .length,
          diagnostics,
          unresolved,
        };
      },
      { behavior: "immediate" },
    );
  } finally {
    stage.close();
  }
}
