import { z } from "zod";
import { sessionSelection } from "./session.dto.ts";

export const exportQuery = sessionSelection.safeExtend({
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  dataset: z.enum(["sessions", "token", "cost", "activity", "pricing"]),
});
export type ExportQuery = z.infer<typeof exportQuery>;
