import { Logger, type OnApplicationShutdown } from '@nestjs/common';
import { DrizzleQueryError, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DatabaseError, Pool, type PoolClient } from 'pg';
import { connectionConfig } from './connectionConfig.ts';

type Queries = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];

/** Sees and changes only the rows of `companyId`. */
export interface CompanyTransaction {
  readonly companyId: string;
  readonly db: Queries;
}

/** Sees global tables only. In company-owned tables it finds no rows and cannot add any. */
export interface GlobalTransaction {
  readonly companyId?: never;
  readonly db: Queries;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The only way to the database. There is no method that gives out a connection or runs a query on
 * company data without a company.
 */
export class Database implements OnApplicationShutdown {
  readonly #pool: Pick<Pool, 'connect' | 'query' | 'end'>;

  constructor(pool: Pick<Pool, 'connect' | 'query' | 'end'>) {
    this.#pool = pool;
  }

  async withCompany<T>(
    companyId: string,
    work: (tx: CompanyTransaction) => Promise<T>,
  ): Promise<T> {
    if (!UUID.test(companyId)) throw new Error('withCompany needs the UUID of a company');
    return this.#transaction(async (db) => {
      // The last argument limits the setting to this transaction, because connections are reused.
      await db.execute(sql`select set_config('app.company_id', ${companyId}, true)`);
      return work({ companyId, db });
    });
  }

  /** For global tables, and for the narrow lookups that happen before the company is known. */
  async withoutCompany<T>(work: (tx: GlobalTransaction) => Promise<T>): Promise<T> {
    return this.#transaction((db) => work({ db }));
  }

  /** Fails when the database cannot answer. */
  async ping(): Promise<void> {
    await this.#pool.query('select 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.#pool.end();
  }

  async #transaction<T>(work: (db: Queries) => Promise<T>): Promise<T> {
    const client = await this.#pool.connect();
    try {
      return await drizzle({ client }).transaction(work);
    } catch (error) {
      throw withoutValues(error);
    } finally {
      // A connection that is still inside a transaction must not serve another company.
      client.release(isInTransaction(client));
    }
  }
}

function isInTransaction(client: PoolClient): boolean {
  return client.getTransactionStatus() !== 'I';
}

/**
 * Drizzle puts the parameters of a failed query in the error message, and PostgreSQL puts the row
 * in `detail`. Both can hold phone numbers or national IDs, and unexpected errors are logged.
 */
function withoutValues(error: unknown): unknown {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  if (cause instanceof DatabaseError) cause.detail = undefined;
  return cause ?? new Error('A database query failed');
}

export function createAppPool(): Pool {
  const logger = new Logger('Database');
  const logLostConnection = (error: Error) => {
    logger.error(`Lost a database connection: ${error.message}`);
  };
  const pool = new Pool(connectionConfig('kikey_app'));
  // Without these listeners, a database restart would stop the whole process.
  pool.on('error', logLostConnection);
  pool.on('connect', (client) => client.on('error', logLostConnection));
  return pool;
}
