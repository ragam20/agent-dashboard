import { spawn } from "node:child_process";
import { once } from "node:events";
import { constants, type BigIntStats } from "node:fs";
import {
  link,
  lstat,
  mkdtemp,
  open,
  realpath,
  rm,
  rmdir,
  unlink,
  type FileHandle,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { validateBackupDirectory } from "./paths.ts";
import type { DashboardDatabase } from "./client.ts";

const sameFile = (a: BigIntStats, b: BigIntStats) => a.dev === b.dev && a.ino === b.ino;
const fdPath = ({ fd }: FileHandle) => `/proc/self/fd/${fd}`;

async function publish(snapshot: FileHandle, backups: FileHandle, name: string) {
  // fs.link() cannot follow the procfs descriptor link. ln -L uses linkat with
  // AT_SYMLINK_FOLLOW, and -T makes an existing destination an error.
  const child = spawn("ln", ["-L", "-T", "--", "/proc/self/fd/3", "/proc/self/fd/4/" + name], {
    stdio: ["ignore", "ignore", "ignore", snapshot.fd, backups.fd],
  });
  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error("Could not publish SQLite backup");
}

export async function createDatabaseBackup(db: DashboardDatabase): Promise<string> {
  const directory = resolve(dirname(db.$client.name), "backups");
  const identity = validateBackupDirectory(directory);
  const pinned = process.platform === "linux";
  const dirFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  await using backups = pinned ? await open(directory, dirFlags) : undefined;
  if (backups && !sameFile(await backups.stat({ bigint: true }), identity)) {
    throw new Error("Dashboard backup directory changed");
  }
  const parent = backups ? fdPath(backups) : directory;

  const timestamp = new Date().toISOString().replaceAll(":", "-");
  const name = `dashboard-${timestamp}.sqlite`;
  const destination = join(directory, name);
  const temporary = await mkdtemp(join(parent, ".snapshot-"));
  const temporaryPath = join(directory, basename(temporary));
  const tempIdentity = await lstat(temporary, { bigint: true });
  async function verifyDirectory() {
    if (
      !sameFile(validateBackupDirectory(directory), identity) ||
      !tempIdentity.isDirectory() ||
      !sameFile(await lstat(temporary, { bigint: true }), tempIdentity) ||
      (await realpath(temporary)) !== temporaryPath
    ) {
      throw new Error("Dashboard backup directory changed");
    }
  }

  let staging: FileHandle | undefined;
  try {
    await verifyDirectory();
    staging = pinned ? await open(temporary, dirFlags) : undefined;
    if (staging && !sameFile(await staging.stat({ bigint: true }), tempIdentity)) {
      throw new Error("Dashboard backup staging directory changed");
    }
    const path = join(staging ? fdPath(staging) : temporary, "dashboard.sqlite");
    await using snapshot = await open(
      path,
      constants.O_CREAT | constants.O_EXCL | constants.O_RDWR | constants.O_NOFOLLOW,
      0o600,
    );
    const original = await snapshot.stat({ bigint: true });
    await verifyDirectory();
    const { totalPages } = await db.$client.backup(path);
    const saved = await snapshot.stat({ bigint: true });
    const header = Buffer.alloc(100);
    const { bytesRead } = await snapshot.read(header, 0, header.length, 0);
    const pageSize = header.readUInt16BE(16);
    if (
      !saved.isFile() ||
      saved.nlink !== 1n ||
      bytesRead !== header.length ||
      header.toString("ascii", 0, 16) !== "SQLite format 3\0" ||
      saved.size !== BigInt(totalPages) * BigInt(pageSize === 1 ? 65536 : pageSize)
    ) {
      throw new Error("SQLite backup did not write the staging file");
    }
    if (process.platform !== "win32") await snapshot.chmod(0o600);
    await verifyDirectory();
    if (!sameFile(await lstat(path, { bigint: true }), original)) {
      throw new Error("SQLite backup staging file changed");
    }
    if (backups) {
      await publish(snapshot, backups, name);
    } else {
      // Platforms without procfs can only link by name. Check the resulting
      // entry before reporting success, and remove a mismatched publication.
      await link(path, destination);
      if (!sameFile(await lstat(destination, { bigint: true }), original)) {
        await unlink(destination);
        throw new Error("SQLite backup staging file changed");
      }
    }
    if (!sameFile(await lstat(destination, { bigint: true }), original)) {
      throw new Error("Published SQLite backup is unavailable");
    }
    return destination;
  } finally {
    try {
      await verifyDirectory();
      if (!pinned || (staging && sameFile(await staging.stat({ bigint: true }), tempIdentity))) {
        const stagingPath = staging ? fdPath(staging) : temporary;
        for (const suffix of ["", "-journal", "-wal", "-shm"]) {
          await rm(join(stagingPath, "dashboard.sqlite" + suffix), { force: true });
        }
        await rmdir(temporary);
      } else {
        console.warn("Could not clean up temporary SQLite backup files");
      }
    } catch {
      console.warn("Could not clean up temporary SQLite backup files");
    } finally {
      await staging?.close().catch(() => {
        console.warn("Could not close the SQLite backup staging directory");
      });
    }
  }
}
