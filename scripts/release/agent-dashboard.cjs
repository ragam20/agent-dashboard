#!/usr/bin/env node
/**
 * CLI entry point for the checkout, npm package and Linux executable.
 * The providers command runs without starting the server or opening SQLite.
 * Start the production server on the default or requested port and stop on SIGINT or SIGTERM.
 */

const { existsSync } = require("node:fs");
const { findPackageJSON } = require("node:module");
const { dirname, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const manifest = findPackageJSON(pathToFileURL(__filename).href);
const root = dirname(manifest);
const { version, agentDashboard } = require(manifest);

function load(name) {
  const file = agentDashboard ? `dist/src/${name}.js` : `apps/server/src/${name}.ts`;
  return import(pathToFileURL(resolve(root, file)).href);
}

module.exports = async function run(args = process.argv.slice(2)) {
  const help = [
    "Usage: agent-dashboard [--port <port> | providers | --help | --version]",
    "",
    "  agent-dashboard              Start on the first available port from 3000",
    "  agent-dashboard --port 8080  Use a fixed port (1-65535), overriding PORT",
    "  agent-dashboard providers    Show active accounts, remaining usage and reset times",
    "",
    "Ports set with --port or PORT must be available.",
  ].join("\n");
  if (args.length === 1 && args[0] === "--version") return console.log(version);
  if (args.length === 1 && args[0] === "--help") return console.log(help);
  const providers = args.length === 1 && args[0] === "providers";
  if (args.length === 2 && args[0] === "--port") {
    process.env.PORT = args[1];
  } else if (args.length && !providers) {
    console.error(help);
    process.exitCode = 1;
    return;
  }
  if (process.versions.node.split(".")[0] !== "26") {
    console.error("Agent Dashboard requires Node.js 26.x");
    process.exitCode = 1;
    return;
  }
  if (providers) {
    try {
      await (await load("cli/providers")).showProviders();
    } catch {
      console.error("Could not check providers. Check the Agent Dashboard installation.");
      process.exitCode = 1;
    }
    return;
  }
  if (!agentDashboard && !existsSync(resolve(root, "apps/web/dist/index.html"))) {
    console.error("Run pnpm build in the Agent Dashboard repository before starting the app.");
    process.exitCode = 1;
    return;
  }
  const base = process.env.VITE_BASE_PATH;
  if (
    agentDashboard &&
    base !== undefined &&
    base.replace(/\/?$/, "/") !== agentDashboard.basePath
  ) {
    console.error("VITE_BASE_PATH must match the path compiled into this distribution.");
    process.exitCode = 1;
    return;
  }
  process.env.NODE_ENV = "production";
  if (agentDashboard) process.env.VITE_BASE_PATH = agentDashboard.basePath;
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    await (await load("server")).runServer(shutdown.signal);
  } catch {
    console.error("Could not load Agent Dashboard. Check the installation and SQLite binding.");
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
};

if (require.main === module) void module.exports();
