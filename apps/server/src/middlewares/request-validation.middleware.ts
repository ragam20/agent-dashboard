import type { RequestHandler } from "express";
import { z } from "zod";

const empty = z.strictObject({});
export const emptyBody = empty.optional();

/** Validate request sections that the controller does not consume. */
export function apiRequest(
  handler: RequestHandler,
  { query = false, body = false }: { query?: boolean; body?: boolean } = {},
): RequestHandler {
  return (req, res, next) => {
    if (!query) empty.parse(req.query);
    if (!body) emptyBody.parse(req.body);
    return handler(req, res, next);
  };
}
