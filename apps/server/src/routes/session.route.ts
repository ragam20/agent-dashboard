import { apiRequest } from "../middlewares/request-validation.middleware.ts";
import type { SessionController } from "../controllers/session.controller.ts";
import { Router } from "express";
export function sessionRoutes(controller: SessionController) {
  const router = Router();
  router.get("/", apiRequest(controller.list, { query: true }));
  router.get("/excluded", apiRequest(controller.excluded, { query: true }));
  router.post("/reimport", apiRequest(controller.reimport, { body: true }));
  router.get("/:id/deletion-preview", apiRequest(controller.preview));
  router.delete("/:id", apiRequest(controller.delete, { body: true }));
  router.get("/:id", apiRequest(controller.detail));
  router.get("/:id/timeline", apiRequest(controller.timeline, { query: true }));
  router.get("/:id/turns", apiRequest(controller.turns, { query: true }));
  return router;
}
