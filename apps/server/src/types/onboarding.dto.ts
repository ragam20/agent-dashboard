import { z } from "zod";

export const agentIds = ["codex", "claude-code"] as const;
type AgentId = (typeof agentIds)[number];

const sourceFields = {
  agentId: z.enum(agentIds),
  enabled: z.boolean(),
};

export const saveSourcesSchema = z.object({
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
            .refine((value) => !value.includes("\0"), "Invalid directory"),
        }),
      ]),
    )
    .length(agentIds.length)
    .refine((sources) => new Set(sources.map(({ agentId }) => agentId)).size === agentIds.length, {
      message: "Provide one source for each agent",
    }),
});

export type SourceInput = z.infer<typeof saveSourcesSchema>["sources"][number];
export type SourceStatus = "detected" | "missing" | "inaccessible" | "not_directory";

export interface SourceDto {
  agentId: AgentId;
  name: string;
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
