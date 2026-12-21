import type { RequestHandler } from "express";
import { env } from "../config/env.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import { hasLocalOrigin, singleHeader } from "../utils/local-origin.ts";

const writeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const readSites = new Set(["same-origin", "same-site", "none"]);
const bindHost = env.HOST === "::1" ? "[::1]" : env.HOST;

export const localRequest: RequestHandler = (req, _res, next) => {
  const site = singleHeader(req, "sec-fetch-site");
  const api = /^\/api(?:\/|$)/i.test(req.path);
  if (
    !hasLocalOrigin(req, bindHost) ||
    (api && site !== undefined && (site === null || !readSites.has(site))) ||
    (writeMethods.has(req.method) &&
      (singleHeader(req, "origin") === undefined ||
        singleHeader(req, "x-agent-dashboard") !== "1" ||
        (site !== undefined && site !== "same-origin")))
  ) {
    throw new HttpException(
      403,
      "Reopen Agent Monitor at its local dashboard address and try again.",
      "LOCAL_REQUEST_REQUIRED",
    );
  }
  if (req.method === "OPTIONS") {
    throw new HttpException(405, "Method not allowed", "METHOD_NOT_ALLOWED");
  }
  next();
};

export const apiBody: RequestHandler = (req, _res, next) => {
  const length = req.headers["content-length"];
  const hasBody = req.headers["transfer-encoding"] !== undefined || Number(length) > 0;
  if (hasBody) {
    if (!singleHeader(req, "content-type") || !req.is("application/json")) {
      throw new HttpException(415, "Use application/json for the request body");
    }
    if (!writeMethods.has(req.method)) {
      throw new HttpException(400, "This method does not accept a request body");
    }
  }
  next();
};
