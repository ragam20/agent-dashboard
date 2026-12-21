import type { Agent } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { IAgentRepository } from "../repositories/agent.repository.ts";
import type { AgentDto, AgentId, AgentProfile } from "../types/agent.dto.ts";
import { checkAgentProfile } from "./agent-profile.service.ts";

export interface IAgentService {
  getAgents(): AgentDto[];
  getAgentById(id: string): AgentDto;
  checkProfile(id: AgentId, connect?: boolean): Promise<AgentProfile | { status: "disconnected" }>;
}

function toAgentDto({ id, name }: Agent): AgentDto {
  return { id, name };
}

export class AgentService implements IAgentService {
  private readonly repository: IAgentRepository;
  private readonly checks = new Map<string, Promise<AgentProfile>>();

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

  async checkProfile(id: AgentId, connect = false) {
    const agent = this.repository.findById(id);
    if (!agent) throw new HttpException(404, "Agent not found");
    const disabledAt = agent.profileDisabledAt;
    const disconnected = { status: "disconnected" } as const;
    if (disabledAt !== null && !connect) return disconnected;

    const key = id + ":" + disabledAt;
    let check = this.checks.get(key);
    if (!check) {
      check = checkAgentProfile(id).finally(() => this.checks.delete(key));
      this.checks.set(key, check);
    }
    const profile = await check;
    if (profile.status !== "connected") return profile;
    if (disabledAt !== null) this.repository.enableProfile(id, disabledAt);
    return this.repository.findById(id)?.profileDisabledAt === null ? profile : disconnected;
  }
}
