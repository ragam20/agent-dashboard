import { Router } from "express";
import type { OnboardingController } from "../controllers/onboarding.controller.ts";

export function onboardingRoutes(controller: OnboardingController): Router {
  const router = Router();
  router.get("/onboarding", controller.getConfiguration);
  router.post("/onboarding", controller.complete);
  router.put("/agent-sources", controller.updateSources);
  return router;
}
