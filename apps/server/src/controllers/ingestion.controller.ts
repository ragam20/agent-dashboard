import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { SyncService } from "../services/sync.service.ts";

export class IngestionController {
  private readonly service: SyncService;

  constructor(service: SyncService) {
    this.service = service;
  }

  status: RequestHandler = (_, res) => {
    res.set("Cache-Control", "no-store").json(successResponse({ sources: this.service.status() }));
  };

  run: RequestHandler = async (_, res) => {
    res.json(successResponse(await this.service.run()));
  };
}
