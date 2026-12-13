import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import type { ModelController } from "../controllers/model.controller.ts";
import { modelRoutes } from "./model.route.ts";
import type { SessionController } from "../controllers/session.controller.ts";
import { sessionRoutes } from "./session.route.ts";
import type { DashboardController } from "../controllers/dashboard.controller.ts";
import { dashboardRoutes } from "./dashboard.route.ts";
import { Router } from "express";
import type { IAgentController } from "../controllers/agent.controller.ts";
import type { IHealthController } from "../controllers/health.controller.ts";
import type { IngestionController } from "../controllers/ingestion.controller.ts";
import type { OnboardingController } from "../controllers/onboarding.controller.ts";
import { agentRoutes } from "./agent.route.ts";
import { healthRoutes } from "./health.route.ts";
import { onboardingRoutes } from "./onboarding.route.ts";
import type { ExportController } from "../controllers/export.controller.ts";
import type { BackupController } from "../controllers/backup.controller.ts";
import { exportRoutes } from "./export.route.ts";
import { backupRoutes } from "./backup.route.ts";

export function apiRoutes(
  health: IHealthController,
  agents: IAgentController,
  onboarding: OnboardingController,
  ingestion: IngestionController,
  dashboard: DashboardController,
  sessions: SessionController,
  models: ModelController,
  exports: ExportController,
  backups: BackupController,
): Router {
  const router = Router();
  router.use("/health", healthRoutes(health));
  router.use("/agents", agentRoutes(agents));
  router.use(onboardingRoutes(onboarding));
  router.post("/ingestion", apiRequest(ingestion.run));
  router.get("/sync/status", apiRequest(ingestion.status));
  router.post("/sync/rescan", apiRequest(ingestion.run));
  router.use("/dashboard", dashboardRoutes(dashboard));
  router.use("/sessions", sessionRoutes(sessions));
  router.use("/models", modelRoutes(models));
  router.use("/exports", exportRoutes(exports));
  router.use("/backups", backupRoutes(backups));
  return router;
}
