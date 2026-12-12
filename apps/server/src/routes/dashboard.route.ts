import { Router } from "express";
import type { DashboardController } from "../controllers/dashboard.controller.ts";
export function dashboardRoutes(controller: DashboardController) {
  const router = Router();
  router.get("/filters", controller.filters);
  router.get("/overview", controller.overview);
  router.get("/analytics", controller.analytics);
  router.get("/projects", controller.projects);
  return router;
}
