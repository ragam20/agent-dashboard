import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { IAgentService } from "../services/agent.service.ts";
import { agentParamsSchema } from "../types/agent.dto.ts";

export interface IAgentController {
  getAgents: RequestHandler;
  getAgentById: RequestHandler;
  checkProfile: RequestHandler;
  connectProfile: RequestHandler;
}

export class AgentController implements IAgentController {
  private readonly service: IAgentService;

  constructor(service: IAgentService) {
    this.service = service;
  }

  getAgents: RequestHandler = (_, res) => {
    res.json(successResponse(this.service.getAgents()));
  };

  getAgentById: RequestHandler = (req, res) => {
    const { id } = agentParamsSchema.parse(req.params);
    res.json(successResponse(this.service.getAgentById(id)));
  };

  checkProfile: RequestHandler = async (req, res) => {
    const { id } = agentParamsSchema.parse(req.params);
    res.json(successResponse(await this.service.checkProfile(id)));
  };

  connectProfile: RequestHandler = async (req, res) => {
    const { id } = agentParamsSchema.parse(req.params);
    res.json(successResponse(await this.service.checkProfile(id, true)));
  };
}
