import type { Request, RequestHandler } from "express";
import { env } from "../config/env.ts";
import { HttpException } from "../exceptions/http.exception.ts";

const writeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const readSites = new Set(["same-origin", "same-site", "none"]);
const bindHost = env.HOST === "::1" ? "[::1]" : env.HOST;
const hosts = new Map<string, string>();
function allowHost(hostname: string, port: number) {
  const authority = `${hostname}:${port}`;
  const origin = `http://${port === 80 ? hostname : authority}`;
  hosts.set(authority, origin);
  if (port === 80) hosts.set(hostname, origin);
}

allowHost(bindHost, env.PORT);
allowHost("localhost", env.PORT);
if (env.NODE_ENV === "development") {
  allowHost("127.0.0.1", 5173);
  allowHost("localhost", 5173);
}

function singleHeader(req: Request, name: string) {
  const values = req.headersDistinct[name];
  if (!values) return undefined;
  return values.length === 1 ? values[0] : null;
}

export const localRequest: RequestHandler = (req, _res, next) => {
  const host = singleHeader(req, "host");
  const origin = singleHeader(req, "origin");
  const expected = hosts.get(host?.toLowerCase() ?? "");
  const site = singleHeader(req, "sec-fetch-site");
  const api = /^\/api(?:\/|$)/i.test(req.path);
  if (
    !expected ||
    (origin !== undefined && origin !== expected) ||
    (api && site !== undefined && (site === null || !readSites.has(site))) ||
    (writeMethods.has(req.method) &&
      (origin !== expected ||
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
