import { defineConfig } from "drizzle-kit";
import { resolveDatabasePaths } from "./src/db/paths.ts";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: { url: resolveDatabasePaths().database },
});
