import { z } from "zod";
import { identity, coverage, countSchema, decimal, project, status, tokens } from "./session";

export const filterOptions = z.object({
  projects: z.array(project),
  models: z.array(z.object({ id: z.string(), name: z.string(), agentId: z.string() })),
  statuses: z.array(status),
  tools: z.array(z.string()),
  efforts: z.array(z.string()),
  unknown: z.object({
    project: z.boolean(),
    model: z.boolean(),
    effort: z.boolean(),
    tool: z.boolean(),
  }),
});
const rank = z.object({ id: z.string(), name: z.string(), tokens: decimal, partial: z.boolean() });
export const overview = z.object({
  asOf: countSchema,
  coverage,
  period: z.object({
    start: z.int().nullable(),
    end: z.int().nullable(),
    timezone: z.string(),
    granularity: z.enum(["hour", "day", "week", "month"]),
  }),
  metrics: z.object({
    tokens,
    sessions: countSchema,
    turns: countSchema,
    toolCalls: countSchema,
    cacheHitRatio: z.number().nullable(),
    runningSessions: countSchema,
  }),
  trend: z.array(z.object({ at: z.int(), tokens: decimal, partial: z.boolean() })),
  running: z.array(identity),
  topModels: z.array(rank.extend({ agentId: z.string().optional() })),
  topProjects: z.array(rank.extend({ directory: z.string().optional() })),
});
export type OverviewData = z.infer<typeof overview>;
export type FilterOptions = z.infer<typeof filterOptions>;
