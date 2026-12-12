import { HttpException } from "../exceptions/http.exception.ts";
import type { IHealthRepository } from "../repositories/health.repository.ts";
import type { HealthDto } from "../types/health.dto.ts";

export interface IHealthService {
  getHealth(): HealthDto;
}

export class HealthService implements IHealthService {
  private readonly repository: IHealthRepository;

  constructor(repository: IHealthRepository) {
    this.repository = repository;
  }

  getHealth(): HealthDto {
    if (!this.repository.isConnected()) throw new HttpException(503, "Database unavailable");
    return { status: "ok", database: "connected" };
  }
}
