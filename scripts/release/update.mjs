import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { readDevApi } from "../../apps/server/src/config/dev-api.ts";
import { acquireInstanceLock, InstanceLockError } from "../../apps/server/src/db/instance-lock.ts";

const root = resolve(import.meta.dirname, "../..");
const remote = "refs/remotes/origin/main";
const busy =
  "Agent Dashboard is currently running.\n\n" +
  "Stop the dashboard with Ctrl+C in its terminal, then run agent-dashboard update again.";

function run(command, args, failure, showOutput = false) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: showOutput ? "inherit" : ["inherit", "pipe", "pipe"],
    // The dashboard lock uses production settings, but the build needs dev dependencies.
    env: { ...process.env, NODE_ENV: undefined },
  });
  if (result.error?.code === "ENOENT") throw new Error(`${command} is required. Check your PATH.`);
  if (result.status !== 0) throw new Error(failure);
  return result.stdout?.trim();
}

function git(...args) {
  return run("git", args, `Could not run git ${args[0]} in ${root}.`);
}

function checkCheckout() {
  if (git("rev-parse", "--show-toplevel") !== root) {
    throw new Error("Update requires an Agent Dashboard Git checkout.");
  }
  const branch = git("branch", "--show-current");
  if (branch !== "main") {
    throw new Error(
      "Automatic updates are only supported on the main branch.\n\n" +
        `Current branch: ${branch || "detached HEAD"}`,
    );
  }
  if (git("status", "--porcelain", "--untracked-files=normal")) {
    throw new Error(`Local changes found in ${root}. Save your changes before updating.`);
  }
  if (readDevApi()) throw new Error(busy);
  return git("rev-parse", "HEAD");
}

export async function updateFromSource(confirm) {
  const current = checkCheckout();
  await using _lock = await acquireInstanceLock().catch((error) => {
    if (error instanceof InstanceLockError) throw new Error(busy);
    throw error;
  });
  run("pnpm", ["--version"], "Could not run pnpm. Check your pnpm installation.");
  console.log("Agent Dashboard Update\n");
  run(
    "git",
    ["fetch", "--no-tags", "--no-recurse-submodules", "origin", `refs/heads/main:${remote}`],
    "Could not fetch origin/main. Check your network connection and Git remote access.",
  );
  const latest = git("rev-parse", remote);
  if (current === latest) return console.log("✓ Agent Dashboard is already up to date.");

  const [ahead, behind] = git("rev-list", "--left-right", "--count", `${current}...${latest}`)
    .split(/\s+/)
    .map(Number);
  if (ahead) {
    throw new Error("Local main has commits missing from origin/main. Resolve them first.");
  }
  const summary = git("log", "-10", "--format=- %s", `${current}..${latest}`);
  console.log(`Current commit     ${current.slice(0, 7)}`);
  console.log(`Latest commit      ${latest.slice(0, 7)}`);
  console.log(`Updates available  ${behind} commit${behind === 1 ? "" : "s"}\n`);
  console.log(stripVTControlCharacters(summary));
  if (behind > 10) console.log(`… and ${behind - 10} more`);
  console.log();
  if (!(await confirm("update"))) return console.log("Update cancelled.");

  if (checkCheckout() !== current || git("rev-parse", remote) !== latest) {
    throw new Error("The checkout changed during confirmation. Run agent-dashboard update again.");
  }
  run(
    "git",
    ["merge", "--ff-only", "--no-autostash", "--no-overwrite-ignore", latest],
    "Could not fast-forward main. Check git status before trying again.",
  );
  console.log("✓ Source updated");
  run(
    "pnpm",
    ["install", "--frozen-lockfile"],
    `Dependency installation failed. In ${root}, run pnpm install --frozen-lockfile && pnpm build.`,
    true,
  );
  console.log("✓ Dependencies installed");
  run("pnpm", ["build"], `Build failed. In ${root}, run pnpm build again.`, true);
  console.log("✓ Dashboard built successfully");
  console.log("\nAgent Dashboard updated successfully.\n\nRun agent-dashboard to start.");
}
