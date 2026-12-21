import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { OnboardingService } from "../services/onboarding.service.ts";
import { resetSchema, saveSourcesSchema } from "../types/onboarding.dto.ts";

export class OnboardingController {
  private readonly service: OnboardingService;

  constructor(service: OnboardingService) {
    this.service = service;
  }

  getConfiguration: RequestHandler = (_, res) => {
    res.set("Cache-Control", "no-store").json(successResponse(this.service.getConfiguration()));
  };

  complete: RequestHandler = (req, res) => {
    const { sources } = saveSourcesSchema.parse(req.body);
    res.json(successResponse(this.service.saveConfiguration(sources, true)));
  };

  issueResetConfirmation: RequestHandler = (_, res) => {
    res.json(successResponse(this.service.issueResetConfirmation()));
  };

  reset: RequestHandler = async (req, res) => {
    const request = resetSchema.parse(req.body);
    res.json(successResponse(await this.service.reset(request)));
  };

  updateSources: RequestHandler = (req, res) => {
    const { sources } = saveSourcesSchema.parse(req.body);
    res.json(successResponse(this.service.saveConfiguration(sources, false)));
  };
}
