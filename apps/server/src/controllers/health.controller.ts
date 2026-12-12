import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { IHealthService } from "../services/health.service.ts";

export interface IHealthController {
  getHealth: RequestHandler;
}

export class HealthController implements IHealthController {
  private readonly service: IHealthService;

  constructor(service: IHealthService) {
    this.service = service;
  }

  getHealth: RequestHandler = (_, res) => {
    res.json(successResponse(this.service.getHealth()));
  };
}
