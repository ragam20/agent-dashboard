import type { RequestHandler } from "express";
import { HttpException } from "../exceptions/http.exception.ts";

export const notFoundMiddleware: RequestHandler = (_req, _res, next) => {
  next(new HttpException(404, "Route not found"));
};
