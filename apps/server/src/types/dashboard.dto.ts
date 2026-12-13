import { z } from "zod";
import { agentIds } from "./onboarding.dto.ts";

export const statuses = ["Running", "Idle", "Unknown"] as const;
const many = (schema: z.ZodType<string>) =>
  z
    .union([schema, z.array(schema).min(1)])
    .transform((value) => [...new Set(Array.isArray(value) ? value : [value])])
    .default([]);
const id = z.union([z.uuid(), z.literal("unknown")]);
const name = z.string().min(1).max(200);
const zone = z
  .string()
  .min(1)
  .max(128)
  .refine((value) => {
    if (/^[+-]/.test(value)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Invalid time zone");
export const profile = z.strictObject({ agent: z.enum(agentIds).optional() });
export const globalQuery = profile
  .extend({
    range: z.enum(["today", "last7", "last30", "month", "all", "custom"]).default("last7"),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    timezone: zone.default(Intl.DateTimeFormat().resolvedOptions().timeZone),
  })
  .refine((q) => q.range !== "custom" || !!(q.from && q.to), "Select both dates")
  .refine((q) => !q.from || !q.to || q.from <= q.to, "Start date must not follow end date");
export const dashboardQuery = globalQuery.safeExtend({
  project: many(id),
  model: many(id),
  status: many(z.enum(statuses)),
  effort: many(name),
  tool: many(name),
});
export type DashboardQuery = z.infer<typeof dashboardQuery>;
