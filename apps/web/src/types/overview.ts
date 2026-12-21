import { costSummary } from "./cost";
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
export const period = z.object({
  start: z.int().nullable(),
  end: z.int().nullable(),
  timezone: z.string(),
  granularity: z.enum(["hour", "day", "week", "month"]),
});
const ratio = z.number().nullable();
export const cache = z.object({
  hitRatio: ratio,
  writeRatio: ratio,
  eligibleEvents: countSchema,
  excludedEvents: countSchema,
  partial: z.boolean(),
});
const numeric = z.object({ previous: ratio, changePercent: ratio, partial: z.boolean() });
export const averageTokens = z
  .string()
  .regex(/^\d+(?:\.\d{1,4})?$/)
  .nullable();
const amount = numeric.extend({ previous: decimal.nullable() });
const dollars = numeric.extend({ previous: costSummary.shape.estimatedCost });
export const comparison = z
  .object({
    period,
    metrics: z.object({
      tokens: amount,
      average: numeric.extend({ previous: averageTokens }),
      sessions: numeric,
      turns: numeric,
      toolCalls: numeric,
      estimatedCost: dollars,
      cacheSavings: dollars,
      pricingCoverage: numeric,
      cacheHitRatio: numeric,
      cacheWriteRatio: numeric,
      reasoningRatio: numeric,
      reasoningCoverage: numeric,
      errors: numeric,
      averageDuration: numeric,
    }),
  })
  .nullable();
export const agentValues = (value: z.ZodType<string | null>) =>
  z.partialRecord(identity.shape.agentId, z.object({ value, partial: z.boolean() }));
export const overview = z.object({
  asOf: countSchema,
  coverage,
  period,
  comparison,
  metrics: z.object({
    cost: costSummary,
    tokens,
    sessions: countSchema,
    turns: countSchema,
    toolCalls: countSchema,
    cache,
    cacheHitRatio: z.number().nullable(),
    runningSessions: countSchema,
  }),
  trend: z.array(
    z.object({
      at: z.int(),
      tokens: decimal,
      partial: z.boolean(),
      byAgent: agentValues(decimal.nullable()),
    }),
  ),
  running: z.array(identity),
  topModels: z.array(rank.extend({ agentId: z.string().optional() })),
  topProjects: z.array(rank.extend({ directory: z.string().optional() })),
});
export type OverviewData = z.infer<typeof overview>;
export type FilterOptions = z.infer<typeof filterOptions>;
