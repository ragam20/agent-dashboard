import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isIPv4 } from "node:net";
import { fileURLToPath } from "node:url";
import { createLogger, defineConfig, loadEnv, type Plugin, type ProxyOptions } from "vite";
import { readDevApi } from "../server/src/config/dev-api.ts";
import { hasLocalOrigin } from "../server/src/utils/local-origin.ts";
import { envSchema } from "./src/config/env.ts";

function apiTarget(value?: string) {
  if (!value) return;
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
    return;
  }
  return new URL(`http://${hostname === "localhost" ? "127.0.0.1" : hostname}:${port}`);
}

function apiProxy(value?: string): ProxyOptions {
  const override = apiTarget(value);
  if (value !== undefined && !override) {
    throw new Error("AGENT_DASHBOARD_API_TARGET must be an HTTP loopback origin");
  }
  return {
    // The proxy needs a target at startup. Resolve the live address per request before streaming.
    target: { host: "127.0.0.1", port: 0 },
    changeOrigin: true,
    configure(proxy) {
      proxy.before("web", "stream", (req, res, options) => {
        const target = override ?? apiTarget(readDevApi());
        if (
          !target ||
          (target.hostname === "127.0.0.1" && Number(target.port || 80) === req.socket.localPort)
        ) {
          res
            .writeHead(503, { "Content-Type": "text/plain" })
            .end("Local dashboard API unavailable");
          return true;
        }
        options.target = target;
        // The guard already checked the browser origin. Never add one to a request without it.
        if (req.headers.origin !== undefined) options.headers = { origin: target.origin };
      });
    },
  };
}

function localViteHost(): Plugin {
  function guard(req: IncomingMessage, res: ServerResponse, next: () => void) {
    if (/^\/api(?:[/?]|$)/i.test(req.url ?? "")) res.setHeader("Cache-Control", "no-store");
    if (hasLocalOrigin(req, "127.0.0.1")) {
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
  }
  return {
    name: "local-dashboard-host",
    config(config) {
      const port = config.server?.port;
      if (port === undefined) return;
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("Port must be an integer between 1 and 65535.");
      }
      return { server: { strictPort: true } };
    },
    configureServer(server) {
      server.middlewares.use(guard);
      server.httpServer?.prependListener("upgrade", (req, socket) => {
        if (!hasLocalOrigin(req, "127.0.0.1")) socket.destroy();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(guard);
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
      // The local-dashboard-host plugin checks the full HTTP authority and Origin.
      allowedHosts: true,
      cors: false,
      proxy: {
        "^/api(?:[/?]|$)": apiProxy(
          process.env.AGENT_DASHBOARD_API_TARGET ?? values.AGENT_DASHBOARD_API_TARGET,
        ),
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
