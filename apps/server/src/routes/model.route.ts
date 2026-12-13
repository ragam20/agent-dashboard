import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { ModelController } from "../controllers/model.controller.ts";
export function modelRoutes(controller: ModelController) {
  const router = Router();
  router.get("/", apiRequest(controller.list, { query: true }));
  router.get("/:modelId/pricing", apiRequest(controller.history));
  router.post("/:modelId/pricing", apiRequest(controller.create, { body: true }));
  router.put("/:modelId/pricing/:pricingId", apiRequest(controller.update, { body: true }));
  return router;
}
