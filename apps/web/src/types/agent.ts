import { z } from "zod";
import { agentIds, catalog, groups, type AgentId } from "../../../server/src/types/agent-catalog";

export { agentIds, catalog, groups, type AgentId };
export const agentId = z.enum(agentIds);
export function agentName(id: string) {
  return Object.hasOwn(catalog, id) ? catalog[id as AgentId].name : id;
}
