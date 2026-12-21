import { z } from "zod";

export const envSchema = z.object({
  VITE_APP_NAME: z.string().trim().min(1).default("Agent Dashboard"),
  VITE_BASE_PATH: z
    .string()
    .regex(/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]*$/)
    .default("/")
    .transform((path) => (path.endsWith("/") ? path : path + "/")),
});

export const env = envSchema.parse(import.meta.env ?? {});
