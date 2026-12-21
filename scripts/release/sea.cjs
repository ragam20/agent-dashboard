/**
 * Startup flow for the Linux executable.
 * Verify and extract embedded files into a private temporary cache directory.
 * Run the shared CLI with the original arguments, then remove the extracted files.
 */

const fs = require("node:fs");
const path = require("node:path");
const { homedir } = require("node:os");
const { createHash } = require("node:crypto");
const { createRequire } = require("node:module");
const { getAsset } = require("node:sea");

async function main() {
  const cache = process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache");
  if (!path.isAbsolute(cache)) throw new Error("Invalid cache path");
  const parent = path.join(cache, "agent-dashboard");
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const parentInfo = fs.lstatSync(parent);
  if (!parentInfo.isDirectory() || parentInfo.uid !== process.getuid() || parentInfo.mode & 0o077) {
    throw new Error("Cache directory is not private");
  }
  const directory = fs.mkdtempSync(path.join(parent, "run-"));
  const cleanup = () => {
    try {
      fs.rmSync(directory, { recursive: true, force: true });
    } catch {
      console.error("Could not clean up the Agent Dashboard runtime cache.");
    }
  };
  process.once("exit", cleanup);
  try {
    for (const entry of JSON.parse(getAsset("manifest", "utf8"))) {
      const { name, size, sha256 } = entry;
      if (
        !name
          .split("/")
          .every((part) => part && part !== "." && part !== ".." && !/[\\\0]/.test(part))
      ) {
        throw new Error("Invalid embedded asset");
      }
      const data = Buffer.from(getAsset(name));
      if (data.length !== size || createHash("sha256").update(data).digest("hex") !== sha256) {
        throw new Error("Invalid embedded asset digest");
      }
      const target = path.join(directory, name);
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.writeFileSync(target, data, { flag: "wx", mode: 0o600 });
    }
    const load = createRequire(path.join(directory, "package.json"));
    await load("./bin/agent-dashboard.cjs")(process.argv.slice(2));
  } finally {
    process.off("exit", cleanup);
    cleanup();
  }
}

main().catch(() => {
  console.error(
    "Could not start Agent Dashboard. Check free space and permissions in the runtime cache.",
  );
  process.exitCode = 1;
});
