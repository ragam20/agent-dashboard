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
import { IngestionRepository } from "./repositories/ingestion.repository.ts";
import { OnboardingRepository } from "./repositories/onboarding.repository.ts";
import { apiRoutes } from "./routes/index.ts";
import { AgentService } from "./services/agent.service.ts";
import { HealthService } from "./services/health.service.ts";
import { IngestionService } from "./services/ingestion.service.ts";
import { OnboardingService } from "./services/onboarding.service.ts";

export function createApp(db: DashboardDatabase): Express {
  const health = new HealthController(new HealthService(new HealthRepository(db)));
  const agents = new AgentController(new AgentService(new AgentRepository(db)));
  const onboarding = new OnboardingController(new OnboardingService(new OnboardingRepository(db)));

  const ingestion = new IngestionController(new IngestionService(new IngestionRepository(db)));
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.use("/api", apiRoutes(health, agents, onboarding, ingestion), notFoundMiddleware);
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
