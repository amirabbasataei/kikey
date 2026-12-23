import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { connectionConfig } from './connectionConfig.ts';

export interface Migration {
  readonly name: string;
  readonly sql: string;
}

/** The same path from `src` and from `dist`, because both are one folder below `apps/api`. */
export const migrationsFolder = new URL('../../../../db/migrations/', import.meta.url);

/** Any number works. It only has to be the same for everyone who runs migrations. */
const MIGRATION_LOCK = 5_459_001;

export async function readMigrations(folder: URL = migrationsFolder): Promise<Migration[]> {
  const names = (await readdir(folder)).sort();
  names.forEach((name, index) => {
    const number = String(index + 1).padStart(4, '0');
    if (!name.startsWith(`${number}_`) || !/^\d{4}_[a-z0-9_]+\.sql$/.test(name)) {
      throw new Error(`Expected a migration named ${number}_<words>.sql, but found ${name}`);
    }
  });
  return Promise.all(
    names.map(async (name) => ({ name, sql: await readFile(new URL(name, folder), 'utf8') })),
  );
}

/** Applies the missing migrations in order, each in its own transaction. Returns their names. */
export async function migrate(
  client: Pick<Client, 'query'>,
  migrations: readonly Migration[],
): Promise<string[]> {
  // Two runs at the same time wait for each other. Closing the connection releases the lock.
  await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
  await client.query(
    `create table if not exists schema_migrations (
       name text primary key,
       sha256 text not null,
       applied_at timestamptz not null default now()
     )`,
  );
  const { rows: applied } = await client.query<{ name: string; sha256: string }>(
    'select name, sha256 from schema_migrations order by name',
  );

  applied.forEach(({ name, sha256 }, index) => {
    const migration = migrations[index];
    if (migration?.name !== name) {
      throw new Error(`The database already has the migration ${name}, which this version lacks`);
    }
    if (hash(migration) !== sha256) {
      throw new Error(`${name} was changed after it was applied. Add a new migration instead.`);
    }
  });

  const missing = migrations.slice(applied.length);
  for (const migration of missing) {
    await client.query('begin');
    try {
      await client.query(migration.sql);
      await client.query('insert into schema_migrations (name, sha256) values ($1, $2)', [
        migration.name,
        hash(migration),
      ]);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw new Error(`${migration.name} failed and was rolled back`, { cause: error });
    }
  }
  return missing.map(({ name }) => name);
}

function hash({ sql }: Migration): string {
  return createHash('sha256').update(sql).digest('hex');
}

/** Connects as the owner of the tables and applies the migrations of this version. */
export async function migrateDatabase(): Promise<string[]> {
  const client = new Client(connectionConfig('kikey_owner'));
  await client.connect();
  try {
    return await migrate(client, await readMigrations());
  } finally {
    await client.end();
  }
}
