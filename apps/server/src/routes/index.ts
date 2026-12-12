import { Router } from "express";
import type { IAgentController } from "../controllers/agent.controller.ts";
import type { IHealthController } from "../controllers/health.controller.ts";
import type { OnboardingController } from "../controllers/onboarding.controller.ts";
import { agentRoutes } from "./agent.route.ts";
import { healthRoutes } from "./health.route.ts";
import { onboardingRoutes } from "./onboarding.route.ts";

export function apiRoutes(
  health: IHealthController,
  agents: IAgentController,
  onboarding: OnboardingController,
): Router {
  const router = Router();
  router.use("/health", healthRoutes(health));
  router.use("/agents", agentRoutes(agents));
  router.use(onboardingRoutes(onboarding));
  return router;
}
