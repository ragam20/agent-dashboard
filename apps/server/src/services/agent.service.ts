import type { Agent } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { IAgentRepository } from "../repositories/agent.repository.ts";
import type { AgentDto } from "../types/agent.dto.ts";

export interface IAgentService {
  getAgents(): AgentDto[];
  getAgentById(id: string): AgentDto;
}

function toAgentDto({ id, name }: Agent): AgentDto {
  return { id, name };
}

export class AgentService implements IAgentService {
  private readonly repository: IAgentRepository;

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
}
