import { z } from "zod";
import { countSchema as count, identity, pagination } from "./session";
const agentId = identity.shape.agentId;
const target = z.object({ agentId, externalSessionId: z.string() });
const key = "[a-zA-Z0-9_./:-]{1,200}";
const simple = new RegExp("^" + key + "$");
const subagent = new RegExp('^\\["subagent","' + key + '","' + key + '"\\]$');
export const reimportBody = target.refine(
  (t) =>
    simple.test(t.externalSessionId) ||
    (t.agentId === "claude-code" && subagent.test(t.externalSessionId)),
);
export type Target = z.infer<typeof target>;
const parentExternalSessionId = z.string().nullable();
export const preview = target.extend({
  id: z.uuid(),
  projectName: z.string().nullable(),
  parentExternalSessionId,
  directChildren: count,
  descendants: count,
  totalSessions: count,
  revision: z.string().min(1),
});
export const deleted = target.extend({
  deletedSessions: count,
  deletedDescendants: count,
  excludedSessions: count,
  excludedAt: count,
});
export const exclusions = z.object({
  pagination,
  items: z.array(
    target.extend({
      parentExternalSessionId,
      rootExternalSessionId: z.string(),
      excludedAt: count,
      exclusionType: z.enum(["direct", "inherited"]),
      canReimport: z.boolean(),
      blockedReason: z
        .enum(["SOURCE_DISABLED", "ANCESTOR_EXCLUDED", "RELATION_CONFLICT"])
        .nullable(),
      blockingAncestorId: z.string().nullable(),
    }),
  ),
});
export const restored = target.extend({
  sessionId: z.uuid(),
  status: z.enum(["success", "partial"]),
  restoredSessions: count,
  restoredDescendants: count,
  alreadyActiveSessions: count,
  missingSessions: count,
  blockedDescendants: count,
  independentlyExcluded: count,
  remainingExcluded: count,
  diagnostics: z.record(z.string().regex(/^[A-Z_]+$/), count),
  unresolved: z.array(
    z.object({
      externalSessionId: z.string(),
      reason: z.enum([
        "SOURCE_NOT_FOUND",
        "SOURCE_UNREADABLE",
        "ANCESTOR_EXCLUDED",
        "RELATION_CONFLICT",
        "INCOMPLETE_SOURCE",
      ]),
    }),
  ),
});
