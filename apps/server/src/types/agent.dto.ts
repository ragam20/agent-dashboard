import { z } from "zod";

import { agentIds } from "./onboarding.dto.ts";

export const agentParamsSchema = z.object({
  id: z.enum(agentIds),
});

export interface AgentDto {
  id: string;
  name: string;
}

export type AgentId = z.infer<typeof agentParamsSchema>["id"];

export interface QuotaWindow {
  label: string;
  remainingPercent: number | null;
  remainingAmount?: number;
  resetsAt: number | null;
}

export interface ConnectedProfile {
  status: "connected";
  email: string | null;
  plan: string | null;
  usage: "available" | "unsupported" | "unavailable";
  limits: QuotaWindow[];
  credits: string | null;
}

export type AgentProfile = ConnectedProfile | { status: "signed_out" | "not_installed" | "error" };
