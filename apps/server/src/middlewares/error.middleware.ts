import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { HttpException } from "../exceptions/http.exception.ts";
import {
  errorResponse,
  type ErrorResponse,
  type ValidationError,
} from "../responses/api.response.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";
import { getHttpErrorCode } from "../utils/http-error-code.ts";

const formFields = new Set([
  "",
  "sources",
  "id",
  "modelId",
  "pricingId",
  "agentId",
  "externalSessionId",
  "revision",
  "inputPrice",
  "outputPrice",
  "cacheReadPrice",
  "cacheWritePrice",
  "effectiveFrom",
  "agent",
  "range",
  "from",
  "to",
  "timezone",
  "project",
  "model",
  "status",
  "effort",
  "tool",
  "query",
  "sort",
  "order",
  "page",
  "limit",
  "dataset",
  "turnId",
  "view",
]);
const inputHints = new Set([
  "Enter an absolute directory or a path starting with ~/",
  "Directory does not exist",
  "Directory cannot be accessed",
  "Path must point to a directory",
  "Choose a directory outside dashboard storage",
  "Enter a non-negative price with up to 12 digits on each side of the decimal point.",
  "Enter at least one price.",
  "Invalid session ID",
  "Invalid directory",
  "Invalid time zone",
  "Select both dates",
  "Start date must not follow end date",
  "Provide one source for each agent",
]);

function validationDetails(error: ZodError): ValidationError[] {
  const fields = new Map<string, Set<string>>();
  for (const issue of error.issues) {
    const path = issue.path.map(String).join(".");
    const field =
      formFields.has(path) ||
      /^sources\.[01](?:\.(?:directory|agentId|enabled|discoveryType))?$/.test(path)
        ? path
        : "";
    const messages = fields.get(field) ?? new Set<string>();
    messages.add(inputHints.has(issue.message) ? issue.message : "Check the value and try again.");
    fields.set(field, messages);
  }
  return Array.from(fields, ([field, messages]) => ({ field, messages: [...messages] }));
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response<ErrorResponse>,
  _next: NextFunction,
): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.set("Cache-Control", "no-store");
  const databaseError = getDatabaseErrorResponse(err);
  if (databaseError) {
    res.status(databaseError.status).json(errorResponse(databaseError.errorInfo));
    return;
  }

  let status = 500;
  let message = "Agent Dashboard could not complete the request.";
  let details: ValidationError[] = [];

  if (err instanceof HttpException) {
    status = err.status;
    message = err.message;
  } else if (err instanceof ZodError) {
    status = 400;
    message = "Validation failed";
    details = validationDetails(err);
  } else if (err instanceof Error) {
    const type = "type" in err ? err.type : undefined;
    if (["entity.parse.failed", "request.size.invalid", "request.aborted"].includes(String(type))) {
      status = 400;
      message = "Invalid JSON body";
    } else if (type === "entity.too.large") {
      status = 413;
      message = "Request body exceeds the 100 KiB limit";
    } else if (type === "charset.unsupported" || type === "encoding.unsupported") {
      status = 415;
      message = "Unsupported request body encoding";
    } else if (err instanceof URIError) {
      status = 400;
      message = "Invalid URL encoding";
    }
  }

  const code =
    err instanceof HttpException && err.code
      ? err.code
      : status === 400
        ? "VALIDATION_ERROR"
        : getHttpErrorCode(status);
  if (status >= 500) console.warn("HTTP request failed", status, code);
  res.status(status).json(errorResponse({ code, message, details }));
}
