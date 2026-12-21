import { randomUUID } from "node:crypto";
import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { ZodError } from "zod";
import { automaticDirectories, canonical, resolveDatabasePaths } from "../db/paths.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { OnboardingRepository } from "../repositories/onboarding.repository.ts";
import type { BackupService } from "./backup.service.ts";
import type { SyncService } from "./sync.service.ts";
import {
  agentIds,
  type OnboardingDto,
  type ResetRequest,
  type SourceInput,
  type SourceStatus,
} from "../types/onboarding.dto.ts";
import { catalog } from "../types/agent-catalog.ts";

function directoryStatus(directory: string): SourceStatus {
  try {
    if (!statSync(directory).isDirectory()) return "not_directory";
    accessSync(directory, constants.R_OK | constants.X_OK);
    return "detected";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "missing";
    if (code === "ENOTDIR") return "not_directory";
    return "inaccessible";
  }
}

const unavailableMessages = {
  missing: "Directory does not exist",
  inaccessible: "Directory cannot be accessed",
  not_directory: "Path must point to a directory",
};

function containsDirectory(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return !isAbsolute(path) && path !== ".." && !path.startsWith(".." + sep);
}

function overlapsStorage(directory: string, storage: string): boolean {
  return containsDirectory(directory, storage) || containsDirectory(storage, directory);
}

export class OnboardingService {
  private readonly repository: OnboardingRepository;

  private readonly sync: SyncService;
  private readonly backup: BackupService;
  private resetConfirmation?: string;

  constructor(repository: OnboardingRepository, sync: SyncService, backup: BackupService) {
    this.sync = sync;
    this.backup = backup;
    this.repository = repository;
  }

  issueResetConfirmation() {
    if (this.repository.settings().onboardingCompletedAt === null)
      throw new HttpException(409, "Complete onboarding first");
    this.resetConfirmation = randomUUID();
    return { confirmation: this.resetConfirmation };
  }

  reset(request: ResetRequest) {
    return this.sync.write(() => {
      const { scope } = request;
      if (scope === "factory" && request.confirmation !== this.resetConfirmation)
        throw new HttpException(409, "Reset code no longer valid", "RESET_CONFIRMATION_INVALID");
      if (this.repository.settings().onboardingCompletedAt === null)
        throw new HttpException(409, "Complete onboarding first");
      if (this.backup.running)
        throw new HttpException(409, "A backup is already running", "BACKUP_IN_PROGRESS");
      this.repository.reset(scope);
      if (scope === "factory") {
        this.resetConfirmation = undefined;
        this.sync.refresh();
      }
      return { scope };
    });
  }

  getConfiguration(): OnboardingDto {
    const settings = this.repository.settings();
    const saved = this.repository.findSources();
    const defaults = automaticDirectories();
    return {
      completed: settings.onboardingCompletedAt !== null,
      historyImportPending: settings.historyImportPending,
      sources: agentIds.map((agentId) => {
        const automatic = defaults[agentId];
        const source = saved.find((row) => row.agentId === agentId);
        const directory = source?.directory ?? automatic;
        const status = directoryStatus(directory);
        return {
          agentId,
          name: catalog[agentId].name,
          hasHistory: this.repository.hasHistory(agentId),
          directory,
          automaticDirectory: automatic,
          discoveryType: source?.discoveryType ?? "automatic",
          enabled:
            source?.enabled ??
            (settings.onboardingCompletedAt === null &&
              settings.autoEnableSources &&
              status === "detected"),
          status,
        };
      }),
    };
  }

  saveConfiguration(inputs: SourceInput[], completing: boolean): OnboardingDto {
    const conflict = completing ? "Onboarding is already complete" : "Complete onboarding first";
    if ((this.repository.settings().onboardingCompletedAt !== null) === completing)
      throw new HttpException(409, conflict);

    const storage = resolveDatabasePaths().dataDir;
    const defaults = automaticDirectories();
    const storageKey = canonical(storage);
    const issues: ConstructorParameters<typeof ZodError>[0] = [];
    const sources = inputs.flatMap((input, index) => {
      const invalid = (message: string) => {
        issues.push({ code: "custom", path: ["sources", index, "directory"], message });
        return [];
      };
      const path =
        input.discoveryType === "automatic"
          ? defaults[input.agentId]
          : input.directory.startsWith("~/")
            ? join(homedir(), input.directory.slice(2))
            : input.directory;
      if (!isAbsolute(path))
        return invalid("Enter an absolute directory or a path starting with ~/");

      const directory = resolve(path);
      const status = directoryStatus(directory);
      if (input.enabled && status !== "detected") return invalid(unavailableMessages[status]);

      let directoryKey = directory;
      try {
        directoryKey = canonical(directory);
      } catch {
        if (input.enabled) return invalid(unavailableMessages.inaccessible);
      }
      if (overlapsStorage(directory, storage) || overlapsStorage(directoryKey, storageKey)) {
        return invalid("Choose a directory outside dashboard storage");
      }
      return [{ ...input, directory, directoryKey }];
    });
    if (issues.length) throw new ZodError(issues);
    if (!this.repository.saveSources(sources, completing)) throw new HttpException(409, conflict);
    this.sync.refresh();
    return this.getConfiguration();
  }
}
