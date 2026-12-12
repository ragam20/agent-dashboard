import { sql } from "drizzle-orm";
import type { DashboardDatabase } from "../db/index.ts";

export interface IHealthRepository {
  isConnected(): boolean;
}

export class HealthRepository implements IHealthRepository {
  private readonly db: DashboardDatabase;

  constructor(db: DashboardDatabase) {
    this.db = db;
  }

  isConnected(): boolean {
    return this.db.$client.open && this.db.get<{ ok: bigint }>(sql`SELECT 1 AS ok`).ok === 1n;
  }
}
