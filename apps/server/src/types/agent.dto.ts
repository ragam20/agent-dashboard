import { z } from "zod";

import { agentIds } from "./onboarding.dto.ts";

export const agentParamsSchema = z.object({
  id: z.enum(agentIds),
});

export interface AgentDto {
  id: string;
  name: string;
}
