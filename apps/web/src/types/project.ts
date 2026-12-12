import { z } from "zod";
import { costSummary } from "./cost";
import { countSchema, coverage, decimal, identity, pagination } from "./session";

const projectItem = z.object({
  id: z.uuid().nullable(),
  name: z.string(),
  directory: z.string().nullable(),
  agents: z.array(identity.shape.agentId),
  sessions: countSchema,
  tokens: decimal,
  partial: z.boolean(),
  hasUsage: z.boolean(),
  cost: costSummary,
  lastActivityAt: countSchema.nullable(),
});
export const projectsResponse = z.object({
  asOf: countSchema,
  items: z.array(projectItem),
  pagination,
  coverage,
});
export type ProjectItem = z.infer<typeof projectItem>;
export type ProjectsResponse = z.infer<typeof projectsResponse>;
