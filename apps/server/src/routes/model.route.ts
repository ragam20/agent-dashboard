import { Router } from "express";
import type { ModelController } from "../controllers/model.controller.ts";
export function modelRoutes(controller: ModelController) {
  const router = Router();
  router.get("/", controller.list);
  router.get("/:modelId/pricing", controller.history);
  router.post("/:modelId/pricing", controller.create);
  router.put("/:modelId/pricing/:pricingId", controller.update);
  return router;
}
