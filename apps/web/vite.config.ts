import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isIPv4 } from "node:net";
import { fileURLToPath } from "node:url";
import { createLogger, defineConfig, loadEnv, type Plugin } from "vite";
import { envSchema } from "./src/config/env.ts";

function apiTarget(value = "http://127.0.0.1:3000") {
  const match = /^http:\/\/(localhost|\[::1\]|127(?:\.\d{1,3}){3})(?::([1-9]\d{0,4}))?\/?$/i.exec(
    value,
  );
  const hostname = match?.[1]?.toLowerCase();
  const port = Number(match?.[2] ?? "80");
  if (
    match?.[0] !== value ||
    !hostname ||
    port > 65535 ||
    (hostname !== "localhost" && hostname !== "[::1]" && !isIPv4(hostname))
  ) {
    throw new Error("AGENT_DASHBOARD_API_TARGET must be an HTTP loopback origin");
  }
  return `http://${hostname === "localhost" ? "127.0.0.1" : hostname}:${port}`;
}

function localViteHost(): Plugin {
  function allowed(req: IncomingMessage, port: number) {
    const [host, ...extraHosts] = req.headersDistinct.host ?? [];
    const [origin, ...extraOrigins] = req.headersDistinct.origin ?? [];
    const authority = host?.toLowerCase();
    return (
      (authority === `localhost:${port}` || authority === `127.0.0.1:${port}`) &&
      extraHosts.length === 0 &&
      extraOrigins.length === 0 &&
      (origin === undefined || origin === `http://${authority}`)
    );
  }

  function guard(port: number) {
    return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
      if (/^\/api(?:[/?]|$)/i.test(req.url ?? "")) res.setHeader("Cache-Control", "no-store");
      if (allowed(req, port)) {
        const path = (req.url ?? "").split("?")[0];
        if (/\/__open-in-editor(?:\/|$)/.test(path)) {
          res.writeHead(404).end();
        } else {
          next();
        }
        return;
      }
      res.writeHead(403, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(
        JSON.stringify({
          success: false,
          timestamp: new Date().toISOString(),
          errorInfo: {
            code: "LOCAL_REQUEST_REQUIRED",
            message: "Reopen Agent Monitor at its local dashboard address and try again.",
            details: [],
          },
        }),
      );
    };
  }
  return {
    name: "local-dashboard-host",
    configureServer(server) {
      server.middlewares.use(guard(5173));
      server.httpServer?.prependListener("upgrade", (req, socket) => {
        if (!allowed(req, 5173)) socket.destroy();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(guard(4173));
    },
  };
}

const logger = createLogger();
const logError = logger.error.bind(logger);
logger.error = (message, options) => {
  if (message.includes("http proxy error:")) {
    logError("Could not reach the local dashboard API", { timestamp: true });
  } else {
    logError(message, options);
  }
};

export default defineConfig(({ mode }) => {
  const values = loadEnv(mode, process.cwd(), ["VITE_", "AGENT_DASHBOARD_API_TARGET"]);
  const env = envSchema.parse(values);
  return {
    base: env.VITE_BASE_PATH,
    plugins: [localViteHost(), react(), tailwindcss()],
    customLogger: logger,
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      // The local-dashboard-host plugin checks the full HTTP authority and Origin.
      allowedHosts: true,
      cors: false,
      proxy: {
        "^/api(?:[/?]|$)": {
          target: apiTarget(
            process.env.AGENT_DASHBOARD_API_TARGET ?? values.AGENT_DASHBOARD_API_TARGET,
          ),
          changeOrigin: false,
        },
      },
    },
    preview: {
      host: "127.0.0.1",
      port: 4173,
      strictPort: true,
      allowedHosts: true,
      cors: false,
      proxy: {},
    },
  };
});
