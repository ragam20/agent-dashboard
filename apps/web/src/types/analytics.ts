import { z } from "zod";
import { overview, cache, averageTokens, agentValues } from "./overview";
import { tokens, countSchema, decimal } from "./session";
import { costSummary } from "./cost";
const ratio = z.number().nullable();
const group = z.object({ id: z.string().nullable(), name: z.string(), tokens });
export const analytics = overview
  .pick({ period: true, asOf: true, coverage: true, comparison: true })
  .extend({
    token: z.object({
      tokens: tokens.extend({ reasoning: decimal.nullable() }),
      events: countSchema,
      attributedTurns: countSchema,
      unattributedEvents: countSchema,
      average: averageTokens,
      totalInput: decimal.nullable(),
      averagePartial: z.boolean(),
      cache,
      categories: z.array(
        z.object({
          key: z.enum(["input", "output", "cacheRead", "cacheWrite"]),
          tokens: decimal.nullable(),
          share: ratio,
          partial: z.boolean(),
        }),
      ),
      trend: overview.shape.trend,
    }),
    model: z.object({
      reasoningRatio: ratio,
      reasoningCoverage: ratio,
      reasoningPartial: z.boolean(),
      outputPartial: z.boolean(),
      models: z.array(
        group.extend({ agentId: z.enum(["codex", "claude-code"]), cost: costSummary }),
      ),
      efforts: z.array(group),
    }),
    cost: z.object({
      summary: costSummary,
      trend: z.array(
        z.object({
          at: z.int(),
          estimatedCost: costSummary.shape.estimatedCost,
          byAgent: agentValues(costSummary.shape.estimatedCost),
          partial: z.boolean(),
        }),
      ),
    }),
    activity: z.object({
      turns: countSchema,
      timedTurns: countSchema,
      durationPartial: z.boolean(),
      averageDuration: ratio,
      errors: countSchema.nullable(),
      errorsPartial: z.boolean(),
      tools: z.array(z.object({ name: z.string().nullable(), calls: countSchema })),
    }),
  });
export type AnalyticsData = z.infer<typeof analytics>;
