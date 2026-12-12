import { z } from "zod";
import { profile } from "./dashboard.dto.ts";
import { agentIds } from "./onboarding.dto.ts";
import { turnsQuery } from "./session.dto.ts";
import { identifier } from "../services/ingestion/metadata.ts";

export const excludedQuery = turnsQuery.extend({
  ...profile.shape,
  query: z.string().trim().default(""),
});
export const deletion = z.strictObject({ revision: z.string().min(1).max(256) });
export const reimportBody = z
  .strictObject({
    agentId: z.enum(agentIds),
    externalSessionId: z.string().min(1).max(430),
  })
  .refine(
    ({ agentId, externalSessionId: id }) => {
      if (identifier(id)) return true;
      if (agentId !== "claude-code") return false;
      try {
        const parts = JSON.parse(id);
        return (
          Array.isArray(parts) &&
          parts.length === 3 &&
          parts[0] === "subagent" &&
          !!identifier(parts[1]) &&
          !!identifier(parts[2]) &&
          JSON.stringify(parts) === id
        );
      } catch {
        return false;
      }
    },
    { path: ["externalSessionId"], message: "Invalid session ID" },
  );
export type ExcludedQuery = z.infer<typeof excludedQuery>;
export type ReimportRequest = z.infer<typeof reimportBody>;
