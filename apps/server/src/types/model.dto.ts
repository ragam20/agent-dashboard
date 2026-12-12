import { z } from "zod";
import { decimal } from "../db/schema/model-pricings.ts";
import { dashboardQuery } from "./dashboard.dto.ts";
import { turnsQuery } from "./session.dto.ts";

export const modelQuery = dashboardQuery.safeExtend(turnsQuery.shape);
export type ModelQuery = z.infer<typeof modelQuery>;
export const pricingBody = z
  .strictObject({
    inputPrice: decimal.nullable(),
    outputPrice: decimal.nullable(),
    cacheReadPrice: decimal.nullable(),
    cacheWritePrice: decimal.nullable(),
    effectiveFrom: z.int().nonnegative().max(8640000000000000),
  })
  .refine(
    (body) =>
      [body.inputPrice, body.outputPrice, body.cacheReadPrice, body.cacheWritePrice].some(
        (rate) => rate !== null,
      ),
    "Enter at least one price.",
  );
export type PricingBody = z.infer<typeof pricingBody>;
