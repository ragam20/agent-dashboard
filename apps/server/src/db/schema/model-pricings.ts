import { sql } from "drizzle-orm";
import { check, customType, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { createdAt, timestamp, uuid } from "./columns.ts";
import { models } from "./models.ts";

export const decimal = z
  .string()
  .regex(
    /^\d{1,12}(?:\.\d{1,12})?$/,
    "Enter a non-negative price with up to 12 digits on each side of the decimal point.",
  )
  .transform((value) => {
    const [whole, fraction = ""] = value.split(".");
    const digits = fraction.replace(/0+$/, "");
    return whole.replace(/^0+(?=\d)/, "") + (digits ? "." + digits : "");
  });

const price = customType<{ data: string; driverData: string }>({
  dataType: () => "text",
  toDriver: (value) => decimal.parse(value),
  fromDriver: (value) => decimal.parse(value),
});

export const modelPricings = sqliteTable(
  "model_pricings",
  {
    id: uuid(),
    modelId: text("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "restrict" }),
    inputPrice: price("input_price"),
    outputPrice: price("output_price"),
    cacheReadPrice: price("cache_read_price"),
    cacheWritePrice: price("cache_write_price"),
    currency: text("currency", { enum: ["USD"] })
      .notNull()
      .default("USD"),
    effectiveFrom: timestamp("effective_from").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("model_pricings_effective_uq").on(t.modelId, t.effectiveFrom),
    check("model_pricings_usd", sql`${t.currency} = 'USD'`),
    check(
      "model_pricings_known_price",
      sql`coalesce(${t.inputPrice}, ${t.outputPrice}, ${t.cacheReadPrice}, ${t.cacheWritePrice}) IS NOT NULL`,
    ),
    ...[t.inputPrice, t.outputPrice, t.cacheReadPrice, t.cacheWritePrice].map((column) =>
      check(`${column.name}_length`, sql`length(${column}) BETWEEN 1 AND 25`),
    ),
  ],
);
