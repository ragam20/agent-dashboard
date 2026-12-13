import { z } from "zod";
import { dashboardQuery } from "./dashboard.dto.ts";
const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());
export const sessionSelection = dashboardQuery.safeExtend({
  query: z.string().trim().max(430).default(""),
  sort: z.enum(["lastActivity", "tokens", "turns"]).default("lastActivity"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export const sessionQuery = sessionSelection.safeExtend({
  page: positive.default(1),
  limit: positive.pipe(z.number().max(100)).default(10),
});
export type SessionQuery = z.infer<typeof sessionQuery>;

export const turnsQuery = z.strictObject({
  page: positive.default(1),
  limit: positive.pipe(z.number().max(100)).default(20),
});
export const timelineQuery = turnsQuery.extend({
  limit: positive.pipe(z.number().max(100)).default(50),
  turnId: z.uuid().optional(),
  view: z.enum(["activity", "models"]).default("activity"),
});
export type TurnsQuery = z.infer<typeof turnsQuery>;
export type TimelineQuery = z.infer<typeof timelineQuery>;
