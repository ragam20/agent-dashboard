import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import {
  errorResponse,
  type ErrorResponse,
  type ValidationError,
} from "../responses/api.response.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";
import { getHttpErrorCode } from "../utils/http-error-code.ts";

const isProduction = env.NODE_ENV === "production";

function validationDetails(error: ZodError): ValidationError[] {
  const fields = new Map<string, string[]>();
  for (const issue of error.issues) {
    const field = issue.path.map(String).join(".");
    const messages = fields.get(field) ?? [];
    messages.push(issue.message);
    fields.set(field, messages);
  }
  return Array.from(fields, ([field, messages]) => ({ field, messages }));
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response<ErrorResponse>,
  next: NextFunction,
): void {
  if (res.headersSent) return next(err);

  const databaseError = getDatabaseErrorResponse(err);
  if (databaseError) {
    res.status(databaseError.status).json(errorResponse(databaseError.errorInfo));
    return;
  }

  let status = 500;
  let message = "Internal Server Error";
  let details: ValidationError[] = [];

  if (err instanceof HttpException) {
    status = err.status;
    message = err.message;
  } else if (err instanceof ZodError) {
    status = 400;
    message = err.issues[0]?.message ?? "Validation failed";
    details = validationDetails(err);
  } else if (err instanceof Error) {
    const type = "type" in err ? err.type : undefined;
    if (type === "entity.parse.failed") {
      status = 400;
      message = "Invalid JSON body";
    } else if (type === "entity.too.large") {
      status = 413;
      message = "Request body too large";
    } else if (err instanceof URIError) {
      status = 400;
      message = "Invalid URL encoding";
    } else if (!_req.originalUrl.startsWith("/api/sessions") && !isProduction) {
      message = err.message;
    }
  }

  const code =
    err instanceof HttpException && err.code
      ? err.code
      : status === 400
        ? "VALIDATION_ERROR"
        : getHttpErrorCode(status);
  const response = errorResponse({ code, message, details });
  if (
    !_req.originalUrl.startsWith("/api/sessions") &&
    !isProduction &&
    err instanceof Error &&
    err.stack
  ) {
    // Parser errors can include fragments of the request in their original message.
    const frames = err.stack.split("\n").filter((line) => line.startsWith("    at "));
    response.stack = [message, ...frames].join("\n");
  }
  res.status(status).json(response);
}
