/**
 * Release flow
 *
 * 1. Run from the repo root with `pnpm pack:cli`, `pnpm pack:linux`,
 *    or `pnpm release:prepare` to build both artifacts.
 * 2. Check the build environment and archive the clean Git commit.
 * 3. Install dependencies from the lockfile and build the web and server apps.
 * 4. Stage the CLI, compiled apps, SQLite migrations, and license files.
 *    Validate the staged files and check that the native SQLite binding loads.
 * 5. Create the npm tarball, the standalone Linux executable, or both.
 * 6. Write checksums, build metadata, and release notes, then print the output path.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const target = process.argv[2];
if (!["cli", "linux", "both"].includes(target)) throw new Error("Expected cli, linux, or both");
const capture = (file, args, cwd = repository) =>
  execFileSync(file, args, { cwd, encoding: "utf8" }).trim();
const run = (file, args, cwd = repository, env = process.env) =>
  execFileSync(file, args, { cwd, env, stdio: "inherit" });
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
const digest = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");
const runtime = "26.13.1";
const nodeHash = "5c063e46bab0fbc1c17cc445d7ff129cbdcd0471be6ed83b6ab864f8143bc864";

if (
  process.platform !== "linux" ||
  process.arch !== "x64" ||
  !process.report.getReport().header.glibcVersionRuntime ||
  process.versions.node !== runtime
)
  throw new Error(`Build on Linux x64 glibc with Node ${runtime}`);
if (capture("git", ["status", "--porcelain"])) throw new Error("Build from a clean commit");
const commit = capture("git", ["rev-parse", "HEAD"]);
const work = mkdtempSync(join(tmpdir(), "agent-dashboard-build-"));
const artifacts = mkdtempSync(join(tmpdir(), "agent-dashboard-artifacts-"));
const source = join(work, "source");
const staging = join(work, "package");
const checkout = join(work, "source.tar");
const basePath = (process.env.VITE_BASE_PATH ?? "/").replace(/\/?$/, "/");
const packageName = process.env.AGENT_DASHBOARD_NPM_PACKAGE ?? "agent-dashboard-release-candidate";
if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(packageName)) {
  throw new Error("Invalid npm package name");
}

function files(root, path = root) {
  return readdirSync(path, { withFileTypes: true })
    .flatMap((entry) => {
      const file = join(path, entry.name);
      if ([".bin", ".modules.yaml", ".pnpm-workspace-state-v1.json"].includes(entry.name))
        return [];
      if (entry.isDirectory()) return files(root, file);
      if (!entry.isFile()) throw new Error(`Unexpected staging entry: ${relative(root, file)}`);
      if (/^(?:\.env(?:\.|$)|.*\.(?:jsonl|sqlite(?:3)?(?:-wal|-shm)?|log)$)/i.test(entry.name)) {
        throw new Error(`Forbidden staging entry: ${relative(root, file)}`);
      }
      return [relative(root, file)];
    })
    .sort();
}

try {
  mkdirSync(source);
  mkdirSync(staging);
  run("git", ["archive", "--format=tar", `--output=${checkout}`, commit]);
  run("tar", ["-xf", checkout, "-C", source]);
  const root = json(join(source, "package.json"));
  const server = json(join(source, "apps/server/package.json"));
  const web = json(join(source, "apps/web/package.json"));
  if (process.env.AGENT_DASHBOARD_NPM_PACKAGE && !existsSync(join(source, "LICENSE"))) {
    throw new Error("Add the approved project license text before packaging the public candidate");
  }
  if (new Set([root.version, server.version, web.version]).size !== 1)
    throw new Error("Workspace versions differ");
  if (capture("pnpm", ["--version"], source) !== root.packageManager.split("@").at(-1))
    throw new Error("Use the pnpm version from packageManager");

  run("pnpm", ["install", "--frozen-lockfile"], source, { ...process.env, CI: "true" });
  run(process.execPath, ["scripts/release/build.mjs"], source);

  const serverRoot = join(source, "apps/server");
  const drizzle = join(serverRoot, "drizzle");
  const journal = json(join(drizzle, "meta/_journal.json"));
  const expectedSql = journal.entries
    .map(({ tag }, index) => {
      if (journal.entries[index].idx !== index || !/^\d{4}_[a-z0-9_]+$/.test(tag))
        throw new Error("Invalid migration journal");
      return tag + ".sql";
    })
    .sort();
  if (
    JSON.stringify(expectedSql) !==
    JSON.stringify(
      readdirSync(drizzle)
        .filter((name) => name.endsWith(".sql"))
        .sort(),
    )
  )
    throw new Error("Migration SQL does not match the journal");

  const dependencies = Object.fromEntries(
    Object.keys(server.dependencies).map((name) => [
      name,
      json(join(serverRoot, "node_modules", name, "package.json")).version,
    ]),
  );
  const allow = [
    "bin",
    "dist/src",
    "web/dist",
    "drizzle",
    "README.md",
    "FEATURE_DOCUMENTATION.md",
    "CHANGELOG.md",
    "LICENSES",
    "LICENSE",
  ];
  const manifest = {
    name: packageName,
    version: root.version,
    type: "module",
    license: root.license,
    private: !process.env.AGENT_DASHBOARD_NPM_PACKAGE,
    description: "Local dashboard for Codex, Claude Code, Grok and Gemini via Antigravity CLI",
    engines: { node: "26.x" },
    os: ["linux"],
    cpu: ["x64"],
    libc: ["glibc"],
    bin: { "agent-dashboard": "bin/agent-dashboard.cjs" },
    files: allow,
    dependencies,
    repository: { type: "git", url: "git+https://github.com/ragam20/agent-dashboard.git" },
    agentDashboard: { basePath, commit },
  };
  writeJson(join(staging, "package.json"), manifest);
  const copy = (from, to = from) =>
    cpSync(join(source, from), join(staging, to), { recursive: true });
  mkdirSync(join(staging, "bin"));
  copy("scripts/release/agent-dashboard.cjs", "bin/agent-dashboard.cjs");
  chmodSync(join(staging, "bin/agent-dashboard.cjs"), 0o755);
  copy("apps/server/dist/src", "dist/src");
  copy("apps/web/dist", "web/dist");
  mkdirSync(join(staging, "drizzle"));
  for (const name of expectedSql) copy("apps/server/drizzle/" + name, "drizzle/" + name);
  copy("apps/server/drizzle/meta", "drizzle/meta");
  copy("README.md");
  copy("FEATURE_DOCUMENTATION.md");
  copy("CHANGELOG.md");
  if (existsSync(join(source, "LICENSE"))) copy("LICENSE");
  mkdirSync(join(staging, "LICENSES"));
  copy("apps/web/src/assets/JetBrainsMono-OFL.txt", "LICENSES/JetBrainsMono-OFL.txt");
  const geist = join(source, "apps/web/node_modules/@fontsource-variable/geist");
  const geistLicense = readdirSync(geist).find((name) => /^license/i.test(name));
  if (!geistLicense) throw new Error("Geist license unavailable");
  cpSync(join(geist, geistLicense), join(staging, "LICENSES/Geist-OFL.txt"));

  const required = [
    "package.json",
    "bin/agent-dashboard.cjs",
    "dist/src/server.js",
    "dist/src/cli/providers.js",
    "dist/src/services/export.activity.worker.js",
    "web/dist/index.html",
    "drizzle/meta/_journal.json",
  ];
  const staged = files(staging);
  for (const file of required) if (!staged.includes(file)) throw new Error(`Missing ${file}`);
  if (
    !staged.some((file) => /^web\/dist\/assets\/.*\.woff2$/.test(file)) ||
    !staged.some((file) => /^web\/dist\/assets\/.*\.css$/.test(file))
  )
    throw new Error("Missing compiled web assets");
  const version = capture(
    process.execPath,
    [join(staging, "bin/agent-dashboard.cjs"), "--version"],
    work,
  );
  if (version !== root.version) throw new Error("CLI version mismatch");

  // Deploy just the runtime closure from the same workspace lockfile.
  const deployed = join(work, "deployed");
  run(
    "pnpm",
    [
      "--filter",
      "./apps/server",
      "deploy",
      "--prod",
      "--legacy",
      "--config.node-linker=hoisted",
      deployed,
    ],
    source,
  );
  const binding = join(deployed, "node_modules/better-sqlite3/build/Release/better_sqlite3.node");
  const libraries = capture("ldd", [binding], work);
  if (libraries.includes("not found") || libraries.includes(work) || libraries.includes(repository))
    throw new Error("SQLite binding is not relocatable");
  run(process.execPath, ["-e", "require(process.argv[1])", binding], work);

  const outputs = [];
  if (target !== "linux") {
    const [preview] = JSON.parse(
      capture("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], staging),
    );
    const listed = preview.files.map(({ path }) => path).sort();
    if (JSON.stringify(staged) !== JSON.stringify(listed) || preview.version !== root.version)
      throw new Error("npm pack contents differ from staging");
    const [pack] = JSON.parse(
      capture(
        "npm",
        ["pack", "--json", "--ignore-scripts", "--pack-destination", artifacts],
        staging,
      ),
    );
    outputs.push(pack.filename);
  }

  if (target !== "cli") {
    const archive = `node-v${runtime}-linux-x64.tar.xz`;
    const response = await fetch(`https://nodejs.org/dist/v${runtime}/${archive}`);
    if (!response.ok || !response.body) throw new Error("Pinned Node archive unavailable");
    const tar = join(work, archive);
    await pipeline(response.body, createWriteStream(tar, { flags: "wx" }));
    if (digest(tar) !== nodeHash) throw new Error("Pinned Node checksum mismatch");
    run("tar", ["-xJf", tar, "-C", work]);
    const nodeRoot = join(work, archive.replace(/\.tar\.xz$/, ""));
    const node = join(nodeRoot, "bin/node");
    cpSync(join(nodeRoot, "LICENSE"), join(staging, "LICENSES/Node.txt"));
    const deps = join(deployed, "node_modules");
    for (const file of files(deps)) {
      const to = join(staging, "node_modules", file);
      mkdirSync(resolve(to, ".."), { recursive: true });
      cpSync(join(deps, file), to);
    }
    const assets = Object.fromEntries(files(staging).map((name) => [name, join(staging, name)]));
    const assetsManifest = join(work, "assets.json");
    writeJson(
      assetsManifest,
      Object.entries(assets).map(([name, file]) => ({
        name,
        size: readFileSync(file).length,
        sha256: digest(file),
      })),
    );
    const binary = `agent-dashboard-v${root.version}-linux-x64`;
    const config = join(work, "sea.json");
    writeJson(config, {
      main: join(source, "scripts/release/sea.cjs"),
      output: join(artifacts, binary),
      disableExperimentalSEAWarning: true,
      useCodeCache: false,
      assets: { ...assets, manifest: assetsManifest },
    });
    run(node, ["--build-sea", config], work);
    chmodSync(join(artifacts, binary), 0o755);
    const seaEnv = { ...process.env, XDG_CACHE_HOME: join(work, "cache") };
    const reported = execFileSync(join(artifacts, binary), ["--version"], {
      cwd: work,
      env: seaEnv,
      encoding: "utf8",
    }).trim();
    if (reported !== root.version) throw new Error("SEA version mismatch");
    outputs.push(binary);
  }

  writeFileSync(
    join(artifacts, "SHA256SUMS"),
    outputs.map((name) => `${digest(join(artifacts, name))}  ${basename(name)}\n`).join(""),
  );
  writeJson(join(artifacts, "BUILD.json"), {
    commit,
    version: root.version,
    packageName,
    basePath,
    node: runtime,
    pnpm: root.packageManager,
    lockfile: digest(join(source, "pnpm-lock.yaml")),
    os: readFileSync("/etc/os-release", "utf8"),
    arch: process.arch,
    glibc: process.report.getReport().header.glibcVersionRuntime,
    libraries,
  });
  cpSync(join(source, "CHANGELOG.md"), join(artifacts, "CHANGELOG.md"));
  cpSync(join(source, `docs/releases/v${root.version}.md`), join(artifacts, "RELEASE-NOTES.md"));
  console.log(`Candidate artifacts: ${artifacts}`);
} catch (error) {
  rmSync(artifacts, { recursive: true, force: true });
  throw error;
} finally {
  rmSync(work, { recursive: true, force: true });
}
