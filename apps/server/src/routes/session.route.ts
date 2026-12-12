import type { SessionController } from "../controllers/session.controller.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import { Router, type RequestHandler } from "express";
const local: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (
    !/^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i.test(req.hostname) ||
    (origin && origin !== req.protocol + "://" + req.get("host")) ||
    req.get("sec-fetch-site") === "cross-site"
  )
    throw new HttpException(403, "Local JSON request required");
  if (!req.is("application/json"))
    throw new HttpException(400, "JSON body required", "VALIDATION_ERROR");
  next();
};
export function sessionRoutes(controller: SessionController) {
  const router = Router();
  router.get("/", controller.list);
  router.get("/excluded", controller.excluded);
  router.post("/reimport", local, controller.reimport);
  router.get("/:id/deletion-preview", controller.preview);
  router.delete("/:id", local, controller.delete);
  router.get("/:id", controller.detail);
  router.get("/:id/timeline", controller.timeline);
  router.get("/:id/turns", controller.turns);
  return router;
}
