#!/usr/bin/env node
/**
 * CLI entry point for the npm package and the Linux executable.
 * Handle `--help` and `--version` before checking Node.js and the compiled base path.
 * With no arguments, start the production server and request shutdown on SIGINT or SIGTERM.
 */

const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { version, agentDashboard } = require("../package.json");

module.exports = async function run(args = process.argv.slice(2)) {
  const help = "Usage: agent-dashboard [--help | --version]";
  if (args.length === 1 && args[0] === "--version") return console.log(version);
  if (args.length === 1 && args[0] === "--help") return console.log(help);
  if (args.length) {
    console.error(help);
    process.exitCode = 1;
    return;
  }
  if (process.versions.node.split(".")[0] !== "26") {
    console.error("Agent Monitor requires Node.js 26.x");
    process.exitCode = 1;
    return;
  }
  const base = process.env.VITE_BASE_PATH;
  if (base !== undefined && base.replace(/\/?$/, "/") !== agentDashboard.basePath) {
    console.error("VITE_BASE_PATH must match the path compiled into this distribution.");
    process.exitCode = 1;
    return;
  }
  process.env.NODE_ENV = "production";
  process.env.VITE_BASE_PATH = agentDashboard.basePath;
  const shutdown = new AbortController();
  const stop = () => shutdown.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const entry = pathToFileURL(resolve(__dirname, "../dist/src/server.js"));
    await (await import(entry.href)).runServer(shutdown.signal);
  } catch {
    console.error("Could not load Agent Monitor. Check the installation and SQLite binding.");
    process.exitCode = 1;
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
};

if (require.main === module) void module.exports();
