import { readFileSync } from "node:fs";
import { findPackageJSON } from "node:module";
import { dirname, resolve } from "node:path";

const manifest = findPackageJSON(import.meta.url);
if (!manifest) throw new Error("Server package directory unavailable");
const root = dirname(manifest);
const { agentDashboard } = JSON.parse(readFileSync(manifest, "utf8"));

export const migrationDirectory = resolve(root, "drizzle");
export const webDirectory = resolve(root, agentDashboard ? "web/dist" : "../web/dist");
export const devApiFile = resolve(root, "node_modules/.cache/agent-dashboard.json");
