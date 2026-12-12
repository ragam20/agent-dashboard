import type { RequestHandler } from "express";
import { successResponse } from "../responses/api.response.ts";
import type { DashboardService } from "../services/dashboard.service.ts";
import { dashboardQuery, profile } from "../types/dashboard.dto.ts";
export class DashboardController {
  private readonly service: DashboardService;
  constructor(service: DashboardService) {
    this.service = service;
  }
  filters: RequestHandler = (req, res) => {
    res.json(successResponse(this.service.filters(profile.parse(req.query).agent)));
  };
  overview: RequestHandler = (req, res) => {
    res.json(successResponse(this.service.overview(dashboardQuery.parse(req.query))));
  };
}
