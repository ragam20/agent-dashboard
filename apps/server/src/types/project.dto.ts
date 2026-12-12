import type { z } from "zod";
import { globalQuery } from "./dashboard.dto.ts";
import { turnsQuery } from "./session.dto.ts";
import type { Cost } from "../services/dashboard/cost.ts";
import type { filterHistory } from "../services/dashboard/filters.ts";
import type { pagination } from "../services/dashboard/pagination.ts";

export const projectQuery = globalQuery.safeExtend(turnsQuery.shape);
export type ProjectQuery = z.infer<typeof projectQuery>;
export type ProjectItem = {
  id: string | null;
  name: string;
  directory: string | null;
  agents: string[];
  sessions: number;
  tokens: string;
  partial: boolean;
  hasUsage: boolean;
  cost: ReturnType<Cost["summary"]>;
  lastActivityAt: number | null;
};
export type ProjectsResponse = {
  asOf: number;
  items: ProjectItem[];
  pagination: ReturnType<typeof pagination>;
  coverage: ReturnType<typeof filterHistory>["coverage"];
};
