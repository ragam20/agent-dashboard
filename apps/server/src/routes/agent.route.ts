import { Router } from "express";
import type { IAgentController } from "../controllers/agent.controller.ts";

export function agentRoutes(controller: IAgentController): Router {
  const router = Router();
  router.get("/", controller.getAgents);
  router.get("/:id", controller.getAgentById);
  return router;
}
