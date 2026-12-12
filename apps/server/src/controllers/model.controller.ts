import type { RequestHandler } from "express";
import { z } from "zod";
import { successResponse } from "../responses/api.response.ts";
import type { ModelService } from "../services/model.service.ts";
import type { PricingService } from "../services/pricing.service.ts";
import { modelQuery, pricingBody } from "../types/model.dto.ts";

export class ModelController {
  private readonly models: ModelService;
  private readonly pricing: PricingService;
  constructor(models: ModelService, pricing: PricingService) {
    this.models = models;
    this.pricing = pricing;
  }
  list: RequestHandler = (req, res) => {
    res.json(successResponse(this.models.list(modelQuery.parse(req.query))));
  };
  history: RequestHandler = (req, res) => {
    res.json(successResponse(this.pricing.history(z.uuid().parse(req.params.modelId))));
  };
  create: RequestHandler = (req, res) => {
    const saved = this.pricing.save(
      z.uuid().parse(req.params.modelId),
      pricingBody.parse(req.body),
    );
    res.status(201).json(successResponse(saved));
  };
  update: RequestHandler = (req, res) => {
    const saved = this.pricing.save(
      z.uuid().parse(req.params.modelId),
      pricingBody.parse(req.body),
      z.uuid().parse(req.params.pricingId),
    );
    res.json(successResponse(saved));
  };
}
