import { realpathSync, statSync, type Stats } from "node:fs";
import chokidar, { type FSWatcher } from "chokidar";
import type { DashboardDatabase } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import { IngestionRepository } from "../repositories/ingestion.repository.ts";
import { IngestionService } from "./ingestion.service.ts";
import { watchedFile } from "./ingestion/files.ts";
import { rejectedEvents } from "./ingestion/input.ts";

export class SyncService {
  readonly ingestion: IngestionService;
  private readonly watchers = new Map<string, FSWatcher>();
  private readonly closing = new Set<Promise<void>>();
  private readonly dirty = new Set<string>();
  private timer?: NodeJS.Timeout;
  private periodic?: NodeJS.Timeout;
  private tail = Promise.resolve();
  private manual = false;
  private stopped = false;

  constructor(db: DashboardDatabase) {
    this.ingestion = new IngestionService(new IngestionRepository(db));
  }

  start() {
    this.refresh();
    // Notifications can be lost during startup, overflow, or a directory rename.
    this.periodic = setInterval(() => this.refresh(), 60_000);
  }

  refresh = () => {
    if (this.stopped) return;
    let sources;
    try {
      sources = this.ingestion.repository.activeSources();
    } catch {
      return;
    }
    for (const id of this.watchers.keys()) {
      if (!sources.some((source) => source.id === id)) this.detach(id);
    }
    for (const source of sources) {
      const { id, directoryKey: root } = source;
      this.schedule(id);
      try {
        if (realpathSync(source.directory) !== root || !statSync(root).isDirectory()) {
          this.detach(id);
          continue;
        }
        if (this.watchers.has(id)) continue;
        const watcher = chokidar.watch(root, {
          // The HTTP server owns process lifetime, including after directory moves.
          persistent: false,
          ignoreInitial: true,
          followSymlinks: false,
          disableGlobbing: true,
          ignored: (path: string, stats?: Stats) =>
            !!stats?.isFile() && !watchedFile(source.agentId, path),
        });
        this.watchers.set(id, watcher);
        const active = () => this.watchers.get(id) === watcher;
        const lost = () => {
          if (!active()) return;
          this.detach(id);
          this.schedule(id);
        };
        watcher.on("error", lost);
        watcher.on("ready", () => {
          if (active()) this.schedule(id);
        });
        watcher.on("all", (event, path) => {
          if (!active()) return;
          if (event === "unlinkDir" && path === root) lost();
          else if (event.endsWith("Dir") || watchedFile(source.agentId, path)) this.schedule(id);
        });
      } catch {
        this.detach(id);
      }
    }
  };

  private detach(id: string) {
    const watcher = this.watchers.get(id);
    if (!watcher) return;
    this.watchers.delete(id);
    const closing = watcher.close().catch(() => {});
    this.closing.add(closing);
    void closing.then(() => this.closing.delete(closing));
  }

  private schedule(id: string) {
    if (this.stopped) return;
    this.dirty.add(id);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      // Keep accumulating changes until the previous writer has drained.
      void this.write(async () => {
        this.timer = undefined;
        if (this.stopped || !this.dirty.size) return;
        const only = new Set(this.dirty);
        this.dirty.clear();
        await this.ingestion.run(only);
      }).catch(() => {
        /* Periodic reconciliation retries database outages. */
      });
    }, 500);
  }

  write<T>(operation: () => T | Promise<T>) {
    if (this.stopped) return Promise.reject<T>(new HttpException(503, "Server stopping"));
    const result = this.tail.then(operation);
    this.tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  async run() {
    if (this.manual || this.stopped) throw new HttpException(409, "Import already running");
    this.manual = true;
    const result = this.write(() => {
      this.dirty.clear();
      return this.ingestion.run();
    });

    try {
      return await result;
    } finally {
      this.manual = false;
    }
  }

  status() {
    return this.ingestion.repository.currentSources().map((source) => ({
      sourceId: source.id,
      agentId: source.agentId,
      enabled: source.enabled,
      watching: this.watchers.has(source.id),
      syncing: this.ingestion.syncing === source.id,
      lastAttemptAt: source.lastAttemptAt,
      lastSyncedAt: source.lastSyncedAt,
      importedSessions: Number(source.importedSessions),
      importedEvents: Number(source.importedEvents),
      ...rejectedEvents(source.diagnostics),
      lastErrorCode: source.lastErrorCode,
      diagnostics: source.diagnostics ?? {},
    }));
  }

  async [Symbol.asyncDispose]() {
    this.stopped = true;
    clearInterval(this.periodic);
    clearTimeout(this.timer);
    for (const id of this.watchers.keys()) this.detach(id);
    await Promise.all([this.tail, ...this.closing]);
    // A SIGTERM may arrive during the debounce window.
    if (this.dirty.size) await this.ingestion.run(this.dirty);
  }
}
