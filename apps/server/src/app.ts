import express, { type Express } from "express";
import { AgentController } from "./controllers/agent.controller.ts";
import { HealthController } from "./controllers/health.controller.ts";
import type { DashboardDatabase } from "./db/index.ts";
import { errorMiddleware } from "./middlewares/error.middleware.ts";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.ts";
import { AgentRepository } from "./repositories/agent.repository.ts";
import { HealthRepository } from "./repositories/health.repository.ts";
import { apiRoutes } from "./routes/index.ts";
import { AgentService } from "./services/agent.service.ts";
import { HealthService } from "./services/health.service.ts";

export function createApp(db: DashboardDatabase): Express {
  const health = new HealthController(new HealthService(new HealthRepository(db)));
  const agents = new AgentController(new AgentService(new AgentRepository(db)));

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.use("/api", apiRoutes(health, agents));
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}
