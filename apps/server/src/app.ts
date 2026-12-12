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
import { notFoundMiddleware } from "./middlewares/not-found.middleware.ts";
import { AgentRepository } from "./repositories/agent.repository.ts";
import { HealthRepository } from "./repositories/health.repository.ts";
import { OnboardingRepository } from "./repositories/onboarding.repository.ts";
import { apiRoutes } from "./routes/index.ts";
import { AgentService } from "./services/agent.service.ts";
import { HealthService } from "./services/health.service.ts";
import { SyncService } from "./services/sync.service.ts";
import { OnboardingService } from "./services/onboarding.service.ts";

export function createApp(db: DashboardDatabase, sync = new SyncService(db)): Express {
  const health = new HealthController(new HealthService(new HealthRepository(db)));
  const agents = new AgentController(new AgentService(new AgentRepository(db)));
  const onboarding = new OnboardingController(
    new OnboardingService(new OnboardingRepository(db), sync.refresh),
  );

  const ingestion = new IngestionController(sync);
  const dashboard = new DashboardController(new DashboardService(new DashboardRepository(db)));
  const session = new SessionController(new SessionService(new SessionRepository(db)));
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.use(
    "/api",
    apiRoutes(health, agents, onboarding, ingestion, dashboard, session),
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
