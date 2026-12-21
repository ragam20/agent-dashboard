#!/usr/bin/env node
/**
 * CLI entry point for the checkout, npm package and Linux executable.
 * Subcommands run without starting the server or opening SQLite.
 * Start the production server on the default or requested port and stop on SIGINT or SIGTERM.
 */

const { existsSync, lstatSync, realpathSync, unlinkSync } = require("node:fs");
const { findPackageJSON } = require("node:module");
const { homedir } = require("node:os");
const { dirname, join, resolve } = require("node:path");
const { createInterface } = require("node:readline");
const { pathToFileURL } = require("node:url");
const manifest = findPackageJSON(pathToFileURL(__filename).href);
const root = dirname(manifest);
const { version, agentDashboard } = require(manifest);

function load(name) {
  const file = agentDashboard ? `dist/src/${name}.js` : `apps/server/src/${name}.ts`;
  return import(pathToFileURL(resolve(root, file)).href);
}

function hasCliLink(link) {
  const entry = lstatSync(link, { throwIfNoEntry: false });
  if (!entry) {
    console.log(`No CLI link at ${link}. Nothing to remove.`);
    return false;
  }
  if (!entry.isSymbolicLink() || realpathSync(link) !== realpathSync(__filename)) {
    throw new Error(`Refusing to remove ${link}. Expected a symlink to this checkout's CLI.`);
  }
  return true;
}

async function confirm(command) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(`Run agent-dashboard ${command} in an interactive terminal.`);
  }
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((done) => {
    prompt.once("close", () => done(""));
    prompt.question("Continue? [y/N] ", done);
  });
  prompt.close();
  return answer === "y" || answer === "Y";
}

async function uninstallCli() {
  const link = join(homedir(), ".local/bin/agent-dashboard");
  if (!hasCliLink(link)) return;
  console.log("Agent Dashboard Uninstall\n");
  console.log(`This will remove the CLI link at\n  ${link}\n`);
  console.log("Your source code, history, settings and backups will be preserved.\n");
  if (!(await confirm("uninstall"))) return console.log("Uninstall cancelled.");

  if (!hasCliLink(link)) return;
  unlinkSync(link);
  console.log(`Removed ${link}.`);
}

module.exports = async function run(args = process.argv.slice(2)) {
  const commands = agentDashboard ? "providers" : "providers | update | uninstall";
  const help = [
    `Usage: agent-dashboard [--port <port> | ${commands} | --help | --version]`,
    "",
    "  agent-dashboard              Start on the first available port from 3000",
    "  agent-dashboard --port 8080  Use a fixed port (1-65535), overriding PORT",
    "  agent-dashboard providers    Show active accounts, remaining usage and reset times",
    ...(agentDashboard
      ? []
      : [
          "  agent-dashboard update       Review and install updates from origin/main",
          "  agent-dashboard uninstall    Remove the local CLI link",
        ]),
    "",
    "Ports set with --port or PORT must be available.",
  ].join("\n");
  if (args.length === 1 && args[0] === "--version") return console.log(version);
  if (args.length === 1 && args[0] === "--help") return console.log(help);
  const providers = args.length === 1 && args[0] === "providers";
  const maintenance = args.length === 1 && ["update", "uninstall"].includes(args[0]);
  if (args.length === 2 && args[0] === "--port") {
    process.env.PORT = args[1];
  } else if (args.length && !providers && !maintenance) {
    console.error(help);
    process.exitCode = 1;
    return;
  }
  if (process.versions.node.split(".")[0] !== "26") {
    console.error("Agent Dashboard requires Node.js 26.x");
    process.exitCode = 1;
    return;
  }
  if (maintenance) {
    try {
      if (agentDashboard) {
        throw new Error(`The ${args[0]} command is only available for source installations.`);
      }
      if (args[0] === "uninstall") return await uninstallCli();
      process.env.NODE_ENV = "production";
      const { updateFromSource } = await import("./update.mjs");
      await updateFromSource(confirm);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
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
