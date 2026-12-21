import { isAbsolute } from "node:path";
import { z } from "zod";

const optionalAgentDirectory = z
  .string()
  .optional()
  .transform((value) => value || undefined);

export const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  HOST: z.union([z.ipv4().startsWith("127."), z.literal("::1")]).default("127.0.0.1"),
  PORT: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(65535)).default(3000),
  VITE_BASE_PATH: z
    .string()
    .regex(/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/)
    .default("/"),
  AGENT_DASHBOARD_DATA_DIR: z
    .string()
    .refine((value) => value === "" || isAbsolute(value), "Expected an absolute path")
    .optional()
    .transform((value) => value || undefined),
  CODEX_HOME: optionalAgentDirectory,
  GROK_HOME: optionalAgentDirectory,
  CLAUDE_CONFIG_DIR: optionalAgentDirectory,
});

const config = envSchema.safeParse(process.env);
if (!config.success) {
  const fields = config.error.issues.map(({ path }) => path[0]).join(", ");
  console.error(`Invalid dashboard configuration (${fields})`);
  process.exit(1);
}
export const env = config.data;
