import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { DashboardController } from "../controllers/dashboard.controller.ts";
export function dashboardRoutes(controller: DashboardController) {
  const router = Router();
  router.get("/filters", apiRequest(controller.filters, { query: true }));
  router.get("/overview", apiRequest(controller.overview, { query: true }));
  router.get("/analytics", apiRequest(controller.analytics, { query: true }));
  router.get("/projects", apiRequest(controller.projects, { query: true }));
  return router;
}
