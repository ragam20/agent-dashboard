import { z } from "zod";

export const agentParamsSchema = z.object({
  id: z.string().regex(/^[^\s/]+$/, "Invalid agent ID"),
});

export interface AgentDto {
  id: string;
  name: string;
}
