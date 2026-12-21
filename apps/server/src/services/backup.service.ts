import { createDatabaseBackup, type DashboardDatabase } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";

export class BackupService {
  private readonly db: DashboardDatabase;
  private active?: Promise<string>;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  get running() {
    return this.active !== undefined;
  }

  async create() {
    if (this.active) {
      throw new HttpException(409, "A backup is already running", "BACKUP_IN_PROGRESS");
    }
    this.active = createDatabaseBackup(this.db);
    try {
      return await this.active;
    } catch (error) {
      if (getDatabaseErrorResponse(error)?.errorInfo.code === "DATABASE_BUSY") throw error;
      const code = (error as NodeJS.ErrnoException | null)?.code ?? "";
      if (["ENOSPC", "EDQUOT"].includes(code) || /^SQLITE_FULL(?:_|$)/.test(code)) {
        throw new HttpException(507, "Not enough space to save the backup", "BACKUP_DISK_FULL");
      }
      if (
        ["EACCES", "EPERM", "EROFS"].includes(code) ||
        /^SQLITE_(CANTOPEN|READONLY)(?:_|$)/.test(code)
      ) {
        throw new HttpException(
          500,
          "The backup directory is not writable",
          "BACKUP_PERMISSION_DENIED",
        );
      }
      throw new HttpException(500, "Could not create database backup", "BACKUP_FAILED");
    } finally {
      this.active = undefined;
    }
  }

  async [Symbol.asyncDispose]() {
    await this.active?.catch(() => {});
  }
}
