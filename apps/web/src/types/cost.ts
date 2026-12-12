import { z } from "zod";
const money = z
  .string()
  .regex(/^-?\d+(?:\.\d{1,18})?$/)
  .nullable();
const amount = z.string().regex(/^\d+$/);
export const costSummary = z.object({
  currency: z.literal("USD"),
  estimatedCost: money,
  cacheSavings: money,
  knownTokens: amount,
  pricedTokens: amount,
  unpricedTokens: amount,
  pricingCoverage: z.number().min(0).max(100).nullable(),
  costPartial: z.boolean(),
  savingsPartial: z.boolean(),
  usagePartial: z.boolean(),
  missingPricing: z.boolean(),
});
export type CostSummary = z.infer<typeof costSummary>;
