import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { IHealthController } from "../controllers/health.controller.ts";

export function healthRoutes(controller: IHealthController): Router {
  const router = Router();
  router.get("/", apiRequest(controller.getHealth));
  return router;
}
