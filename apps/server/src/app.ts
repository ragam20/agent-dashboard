import { SessionManagementService } from "./services/session-management.service.ts";
import { ModelController } from "./controllers/model.controller.ts";
import { ModelRepository } from "./repositories/model.repository.ts";
import { PricingRepository } from "./repositories/pricing.repository.ts";
import { ModelService } from "./services/model.service.ts";
import { PricingService } from "./services/pricing.service.ts";
import { SessionService } from "./services/session.service.ts";
import { SessionRepository } from "./repositories/session.repository.ts";
import { SessionController } from "./controllers/session.controller.ts";
import { DashboardService } from "./services/dashboard.service.ts";
import { DashboardRepository } from "./repositories/dashboard.repository.ts";
import { DashboardController } from "./controllers/dashboard.controller.ts";
import express, { type Express } from "express";
import { findPackageJSON } from "node:module";
import { dirname, resolve } from "node:path";
import { env } from "./config/env.ts";
import { AgentController } from "./controllers/agent.controller.ts";
import { HealthController } from "./controllers/health.controller.ts";
import { IngestionController } from "./controllers/ingestion.controller.ts";
import { OnboardingController } from "./controllers/onboarding.controller.ts";
import type { DashboardDatabase } from "./db/index.ts";
import { errorMiddleware } from "./middlewares/error.middleware.ts";
import { apiBody, localRequest } from "./middlewares/local-request.middleware.ts";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.ts";
import { AgentRepository } from "./repositories/agent.repository.ts";
import { HealthRepository } from "./repositories/health.repository.ts";
import { OnboardingRepository } from "./repositories/onboarding.repository.ts";
import { apiRoutes } from "./routes/index.ts";
import { AgentService } from "./services/agent.service.ts";
import { HealthService } from "./services/health.service.ts";
import { SyncService } from "./services/sync.service.ts";
import { OnboardingService } from "./services/onboarding.service.ts";
import { BackupController } from "./controllers/backup.controller.ts";
import { ExportController } from "./controllers/export.controller.ts";
import { ExportRepository } from "./repositories/export.repository.ts";
import { BackupService } from "./services/backup.service.ts";
import { ExportService } from "./services/export.service.ts";

export function createApp(
  db: DashboardDatabase,
  sync = new SyncService(db),
  backup = new BackupService(db),
): Express {
  const health = new HealthController(new HealthService(new HealthRepository(db)));
  const agents = new AgentController(new AgentService(new AgentRepository(db)));
  const onboarding = new OnboardingController(
    new OnboardingService(new OnboardingRepository(db), sync.refresh),
  );

  const ingestion = new IngestionController(sync);
  const prices = new PricingRepository(db);
  const models = new ModelController(
    new ModelService(new ModelRepository(db), prices),
    new PricingService(prices),
  );
  const dashboard = new DashboardController(
    new DashboardService(new DashboardRepository(db), prices),
  );
  const session = new SessionController(
    new SessionService(new SessionRepository(db), prices),
    new SessionManagementService(db, sync),
  );
  const exports = new ExportController(new ExportService(new ExportRepository(db), prices));
  const backups = new BackupController(backup);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(localRequest);
  app.use(
    "/api",
    apiBody,
    express.json({ limit: 100 * 1024 }),
    apiRoutes(health, agents, onboarding, ingestion, dashboard, session, models, exports, backups),
    notFoundMiddleware,
  );
  if (env.NODE_ENV === "production") {
    const manifest = findPackageJSON(import.meta.url);
    if (!manifest) throw new Error("Server package directory unavailable");
    const web = resolve(dirname(manifest), "../web/dist");
    const spa = express.Router();
    spa.use(express.static(web, { index: false }));
    spa.get("/{*path}", (req, res, next) => {
      if (req.path.startsWith("/assets/") || !req.accepts("html")) return next();
      res.sendFile(resolve(web, "index.html"));
    });
    app.use(env.VITE_BASE_PATH.replace(/\/$/, "") || "/", spa);
  }
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}
