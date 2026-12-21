import { chmodSync, existsSync, lstatSync, mkdirSync, realpathSync, statfsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import envPaths from "env-paths";
import { env } from "../config/env.ts";

export function resolveDatabasePaths() {
  const app = env.NODE_ENV === "production" ? "agent-dashboard" : "agent-dashboard-dev";
  const directory = env.AGENT_DASHBOARD_DATA_DIR ?? envPaths(app, { suffix: "" }).data;
  if (!isAbsolute(directory)) {
    throw new Error("The dashboard data directory must be absolute");
  }
  const dataDir = resolve(directory);
  return {
    dataDir,
    database: join(dataDir, "dashboard.sqlite"),
    backups: join(dataDir, "backups"),
  };
}

// Resolve aliases even when the final directory has not been created yet.
export function canonical(path: string): string {
  if (existsSync(path)) return realpathSync(path);
  const parent = dirname(path);
  if (parent === path) throw new Error("Dashboard storage is unavailable");
  return join(canonical(parent), basename(path));
}

export function automaticDirectories() {
  return {
    codex: resolve(env.CODEX_HOME ?? join(homedir(), ".codex"), "sessions"),
    "claude-code": resolve(env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"), "projects"),
    grok: resolve(env.GROK_HOME ?? join(homedir(), ".grok"), "sessions"),
    gemini: join(homedir(), ".gemini", "antigravity-cli", "conversations"),
  };
}

function validateStorage(path: string) {
  const sources = Object.values(automaticDirectories());
  const target = canonical(path);
  for (const source of sources.map(canonical)) {
    if (target === source || target.startsWith(source + sep)) {
      throw new Error("Dashboard storage overlaps an agent source");
    }
  }
  for (let current = target; ; current = dirname(current)) {
    const git = join(current, ".git");
    if (existsSync(join(git, "HEAD")) || lstatSync(git, { throwIfNoEntry: false })?.isFile()) {
      throw new Error("Dashboard storage is inside a Git repository");
    }
    if (current === dirname(current)) break;
  }

  let existing = target;
  while (!existsSync(existing)) existing = dirname(existing);
  // NFS, SMB, CIFS, SMB2, AFS, 9P and Ceph on Linux.
  const remote = [0x6969, 0x517b, 0xff534d42, 0xfe534d42, 0x5346414f, 0x1021997, 0xc36400];
  if (
    target.startsWith("\\\\") ||
    (process.platform === "linux" && remote.includes(statfsSync(existing).type >>> 0))
  ) {
    throw new Error("Dashboard storage requires a local filesystem");
  }
}

export function validateBackupDirectory(directory: string) {
  const info = lstatSync(directory, { bigint: true });
  if (!info.isDirectory() || realpathSync(directory) !== directory) {
    throw new Error("Invalid dashboard backup directory");
  }
  validateStorage(directory);
  return info;
}

export function prepareDatabasePaths() {
  const paths = resolveDatabasePaths();
  validateStorage(paths.dataDir);
  const backups = lstatSync(paths.backups, { throwIfNoEntry: false });
  if (backups) {
    if (!backups.isDirectory()) throw new Error("Invalid dashboard backup directory");
    validateStorage(paths.backups);
  }
  for (const file of [paths.database, paths.database + "-wal", paths.database + "-shm"]) {
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (!entry) continue;
    if (!entry.isFile() || entry.nlink !== 1) {
      throw new Error("Invalid dashboard storage entry");
    }
    if (process.platform !== "win32") chmodSync(file, 0o600);
  }
  mkdirSync(paths.dataDir, { recursive: true, mode: 0o700 });
  mkdirSync(paths.backups, { recursive: true, mode: 0o700 });
  return paths;
}
