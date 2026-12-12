import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { check, customType, text, type SQLiteColumn } from "drizzle-orm/sqlite-core";
import { z } from "zod";

export const uuid = () => text("id").primaryKey().notNull().$defaultFn(randomUUID);

const epoch = z.int().nonnegative();
export const timestamp = customType<{ data: number; driverData: number | bigint }>({
  dataType: () => "integer",
  toDriver: (value) => epoch.parse(value),
  fromDriver: (value) => epoch.parse(Number(value)),
});

export const createdAt = () => timestamp("created_at").notNull().$defaultFn(Date.now);
export const updatedAt = () => timestamp("updated_at").notNull().$defaultFn(Date.now);

// The connection returns SQLite integers as bigint, including counts above 2^53.
export const counter = customType<{ data: bigint; driverData: bigint }>({
  dataType: () => "integer",
});

const code = z.string().regex(/^[A-Z][A-Z0-9_]*$/);
export const errorCode = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => code.parse(value),
});

export function nonNegative(...columns: SQLiteColumn[]) {
  return columns.map((column) =>
    check(
      `${column.name}_non_negative`,
      sql`${column} IS NULL OR (typeof(${column}) = 'integer' AND ${column} >= 0)`,
    ),
  );
}

export function allowed(column: SQLiteColumn, values: readonly string[]) {
  return check(`${column.name}_allowed`, sql`${column} IN ${values}`.inlineParams());
}
