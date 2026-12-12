import { Router } from "express";
import type { IAgentController } from "../controllers/agent.controller.ts";
import type { IHealthController } from "../controllers/health.controller.ts";
import { agentRoutes } from "./agent.route.ts";
import { healthRoutes } from "./health.route.ts";

export function apiRoutes(health: IHealthController, agents: IAgentController): Router {
  const router = Router();
  router.use("/health", healthRoutes(health));
  router.use("/agents", agentRoutes(agents));
  return router;
}
