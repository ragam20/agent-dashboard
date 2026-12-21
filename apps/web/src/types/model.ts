import { z } from "zod";
import { agentId } from "@/types/agent";
import { costSummary } from "./cost";
import { countSchema, pagination, tokens } from "./session";
const time = countSchema.nullable();
export const modelsResponse = z.object({
  asOf: countSchema,
  pagination,
  items: z.array(
    z.object({
      id: z.uuid().nullable(),
      agentId,
      identifier: z.string().nullable(),
      name: z.string(),
      firstSeenAt: time,
      lastSeenAt: time,
      hasUsage: z.boolean(),
      tokens,
      cost: costSummary,
      pricing: z
        .object({
          status: z.enum(["configured", "partial", "not_configured", "scheduled"]),
          versionCount: countSchema,
          currentEffectiveFrom: time,
          nextEffectiveFrom: time,
        })
        .nullable(),
    }),
  ),
});
export const priceFields = [
  ["inputPrice", "Regular input"],
  ["outputPrice", "Output"],
  ["cacheReadPrice", "Cache read"],
  ["cacheWritePrice", "Cache write"],
] as const;
const rate = z
  .string()
  .regex(
    /^\d{1,12}(?:\.\d{1,12})?$/,
    "Enter a non-negative price with up to 12 digits on each side of the decimal point.",
  )
  .nullable();
export const pricingBody = z
  .object({
    effectiveFrom: z
      .int("Enter a valid local date and time.")
      .min(0, "Choose a date from 1970 onwards.")
      .max(8640000000000000),
    inputPrice: rate,
    outputPrice: rate,
    cacheReadPrice: rate,
    cacheWritePrice: rate,
  })
  .refine((body) => priceFields.some(([key]) => body[key] !== null), "Enter at least one price.");
export const pricingVersion = pricingBody.safeExtend({
  id: z.uuid(),
  modelId: z.uuid(),
  effectiveUntil: time,
  createdAt: countSchema,
  currency: z.literal("USD"),
  status: z.enum(["active", "historical", "scheduled"]),
});
export type ModelItem = z.infer<typeof modelsResponse>["items"][number];
export type PricingVersion = z.infer<typeof pricingVersion>;
export type PricingBody = z.infer<typeof pricingBody>;
