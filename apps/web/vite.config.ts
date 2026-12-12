import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import { envSchema } from "./src/config/env.ts";

export default defineConfig(({ mode }) => {
  const env = envSchema.parse(loadEnv(mode, process.cwd()));
  return {
    base: env.VITE_BASE_PATH,
    plugins: [react(), tailwindcss()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      proxy: {
        "/api": {
          target: process.env.AGENT_DASHBOARD_API_TARGET ?? "http://127.0.0.1:3000",
          changeOrigin: false,
        },
      },
    },
  };
});
