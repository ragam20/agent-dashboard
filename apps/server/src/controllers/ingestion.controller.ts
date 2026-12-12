import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { IngestionService } from "../services/ingestion.service.ts";

export class IngestionController {
  private readonly service: IngestionService;

  constructor(service: IngestionService) {
    this.service = service;
  }

  run: RequestHandler = async (_, res) => {
    res.json(successResponse(await this.service.run()));
  };
}
