import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { BackupService } from "../services/backup.service.ts";

export class BackupController {
  private readonly service: BackupService;

  constructor(service: BackupService) {
    this.service = service;
  }

  create: RequestHandler = async (_, res) => {
    const path = await this.service.create();
    res.set("Cache-Control", "no-store").status(201).json(successResponse({ path }));
  };
}
