import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { OnboardingController } from "../controllers/onboarding.controller.ts";

export function onboardingRoutes(controller: OnboardingController): Router {
  const router = Router();
  router.get("/onboarding", apiRequest(controller.getConfiguration));
  router.post("/onboarding", apiRequest(controller.complete, { body: true }));
  router.put("/agent-sources", apiRequest(controller.updateSources, { body: true }));
  router.post("/settings/reset/confirmation", apiRequest(controller.issueResetConfirmation));
  router.post("/settings/reset", apiRequest(controller.reset, { body: true }));
  return router;
}
