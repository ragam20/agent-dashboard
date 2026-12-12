import { z } from "zod";
import { dashboardQuery } from "./dashboard.dto.ts";
const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());
export const sessionQuery = dashboardQuery.safeExtend({
  query: z.string().trim().default(""),
  page: positive.default(1),
  limit: positive.pipe(z.number().max(100)).default(10),
  sort: z.enum(["lastActivity", "tokens", "turns"]).default("lastActivity"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type SessionQuery = z.infer<typeof sessionQuery>;

export const turnsQuery = z.object({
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
