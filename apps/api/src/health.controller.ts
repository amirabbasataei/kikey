import type { HealthResponse } from '@kikey/contracts';
import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Database } from './database/database.ts';

@Controller('health')
export class HealthController {
  readonly #logger = new Logger(HealthController.name);
  readonly #database: Database;

  constructor(database: Database) {
    this.#database = database;
  }

  /** Healthy means that this process answers and reaches the database. */
  @Get()
  async getHealth(): Promise<HealthResponse> {
    try {
      await this.#database.ping();
    } catch (error) {
      this.#logger.error(`No answer from the database: ${String(error)}`);
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
