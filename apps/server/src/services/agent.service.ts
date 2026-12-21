import type { Agent } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { IAgentRepository } from "../repositories/agent.repository.ts";
import type { AgentDto, AgentId, AgentProfile } from "../types/agent.dto.ts";
import { checkAgentProfile } from "./agent-profile.service.ts";

export interface IAgentService {
  getAgents(): AgentDto[];
  getAgentById(id: string): AgentDto;
  checkProfile(id: AgentId): Promise<AgentProfile>;
}

function toAgentDto({ id, name }: Agent): AgentDto {
  return { id, name };
}

export class AgentService implements IAgentService {
  private readonly repository: IAgentRepository;
  private readonly checks = new Map<AgentId, Promise<AgentProfile>>();

  constructor(repository: IAgentRepository) {
    this.repository = repository;
  }

  getAgents(): AgentDto[] {
    return this.repository.findAll().map(toAgentDto);
  }

  getAgentById(id: string): AgentDto {
    const agent = this.repository.findById(id);
    if (!agent) throw new HttpException(404, "Agent not found");
    return toAgentDto(agent);
  }

  checkProfile(id: AgentId) {
    const pending = this.checks.get(id);
    if (pending) return pending;
    const check = checkAgentProfile(id).finally(() => this.checks.delete(id));
    this.checks.set(id, check);
    return check;
  }
}
