/**
 * Production build flow for `pnpm build` and release packaging.
 * Normalize and validate VITE_BASE_PATH, then build the web app before the server.
 */

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cwd = fileURLToPath(new URL("../../", import.meta.url));
const base = (process.env.VITE_BASE_PATH ?? "/").replace(/\/?$/, "/");
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base) || /^\/api\//i.test(base)) {
  throw new Error("Invalid production base path");
}
for (const app of ["web", "server"]) {
  execFileSync("pnpm", ["--dir", `apps/${app}`, "run", "build"], {
    cwd,
    stdio: "inherit",
    env: { ...process.env, VITE_BASE_PATH: base, VITE_APP_NAME: "Agent Dashboard" },
  });
}
