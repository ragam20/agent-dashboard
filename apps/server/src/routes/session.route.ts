import { Router } from "express";
import type { SessionController } from "../controllers/session.controller.ts";
export function sessionRoutes(controller: SessionController) {
  const router = Router();
  router.get("/", controller.list);
  router.get("/:id", controller.detail);
  router.get("/:id/timeline", controller.timeline);
  router.get("/:id/turns", controller.turns);
  return router;
}
