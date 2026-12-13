import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { ExportController } from "../controllers/export.controller.ts";

export function exportRoutes(controller: ExportController) {
  const router = Router();
  router.get("/csv", apiRequest(controller.csv, { query: true }));
  return router;
}
