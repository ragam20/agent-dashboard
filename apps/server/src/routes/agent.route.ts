import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { IAgentController } from "../controllers/agent.controller.ts";

export function agentRoutes(controller: IAgentController): Router {
  const router = Router();
  router.get("/", apiRequest(controller.getAgents));
  router.get("/:id", apiRequest(controller.getAgentById));
  router.post("/:id/profile/check", apiRequest(controller.checkProfile));
  router.post("/:id/profile/connect", apiRequest(controller.connectProfile));
  return router;
}
