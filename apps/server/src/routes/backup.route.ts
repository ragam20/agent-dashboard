import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import { Router } from "express";
import type { BackupController } from "../controllers/backup.controller.ts";

export function backupRoutes(controller: BackupController) {
  const router = Router();
  router.post("/", apiRequest(controller.create));
  return router;
}
