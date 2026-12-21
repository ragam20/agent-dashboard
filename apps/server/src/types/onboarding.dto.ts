import { isAbsolute } from "node:path";
import { z } from "zod";

import { agentIds, type AgentId } from "./agent-catalog.ts";
export { agentIds };

export const resetSchema = z.discriminatedUnion("scope", [
  z.strictObject({ scope: z.literal("providers") }),
  z.strictObject({ scope: z.literal("factory"), confirmation: z.uuidv4() }),
]);
export type ResetRequest = z.infer<typeof resetSchema>;
export type ResetScope = ResetRequest["scope"];

const sourceFields = {
  agentId: z.enum(agentIds),
  enabled: z.boolean(),
};

export const saveSourcesSchema = z.strictObject({
  sources: z
    .array(
      z.discriminatedUnion("discoveryType", [
        z.strictObject({ ...sourceFields, discoveryType: z.literal("automatic") }),
        z.strictObject({
          ...sourceFields,
          discoveryType: z.literal("manual"),
          directory: z
            .string()
            .trim()
            .min(1)
            .max(4096)
            .refine((value) => !value.includes("\0"), "Invalid directory")
            .refine(
              (value) => isAbsolute(value) || value.startsWith("~/"),
              "Enter an absolute directory or a path starting with ~/",
            ),
        }),
      ]),
    )
    .refine(
      (sources) => {
        const ids = new Set(sources.map(({ agentId }) => agentId));
        // Clients from before Grok and Gemini only submit the two original sources.
        return (
          ids.size === sources.length &&
          (ids.size === agentIds.length ||
            (ids.size === 2 && ids.has("codex") && ids.has("claude-code")))
        );
      },
      {
        message: "Provide one source for each agent",
      },
    ),
});

export type SourceInput = z.infer<typeof saveSourcesSchema>["sources"][number];
export type SourceStatus = "detected" | "missing" | "inaccessible" | "not_directory";

export interface SourceDto {
  agentId: AgentId;
  name: string;
  hasHistory: boolean;
  directory: string;
  automaticDirectory: string;
  discoveryType: SourceInput["discoveryType"];
  enabled: boolean;
  status: SourceStatus;
}

export interface OnboardingDto {
  completed: boolean;
  historyImportPending: boolean;
  sources: SourceDto[];
}
