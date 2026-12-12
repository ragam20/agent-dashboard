import Database from "better-sqlite3";
import { DrizzleError, DrizzleQueryError } from "drizzle-orm";
import type { ErrorInfo } from "../responses/api.response.ts";

function databaseError(status: number, code: string, message: string) {
  const errorInfo: ErrorInfo = { code, message, details: [] };
  return { status, errorInfo };
}

export function getDatabaseErrorResponse(err: unknown) {
  const wrapped = err instanceof DrizzleQueryError || err instanceof DrizzleError;
  const cause = wrapped ? err.cause : err;
  if (!(cause instanceof Database.SqliteError) && !wrapped) return;

  const code = cause instanceof Database.SqliteError ? cause.code : "";
  if (/^SQLITE_(BUSY|LOCKED)(_|$)/.test(code)) {
    return databaseError(503, "DATABASE_BUSY", "Database is busy");
  }
  if (/^SQLITE_CANTOPEN(_|$)/.test(code)) {
    return databaseError(503, "DATABASE_UNAVAILABLE", "Database unavailable");
  }

  switch (code) {
    case "SQLITE_CONSTRAINT_PRIMARYKEY":
    case "SQLITE_CONSTRAINT_UNIQUE":
      return databaseError(409, "DUPLICATE_ENTRY", "Entry already exists");
    case "SQLITE_CONSTRAINT_FOREIGNKEY":
      return databaseError(409, "FOREIGN_KEY_CONSTRAINT", "Related record conflict");
    case "SQLITE_CONSTRAINT_CHECK":
      return databaseError(400, "CHECK_CONSTRAINT", "Invalid field value");
    case "SQLITE_CONSTRAINT_NOTNULL":
      return databaseError(400, "NOT_NULL_CONSTRAINT", "A required field is missing");
    default:
      return databaseError(500, "DATABASE_ERROR", "Database error");
  }
}
