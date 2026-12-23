import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Client } from 'pg';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectionConfig } from './connectionConfig.ts';
import { migrate, readMigrations, type Migration } from './migrations.ts';

const first = { name: '0001_first.sql', sql: 'create table first ()' };
const second = { name: '0002_second.sql', sql: 'create table second ()' };

/** Remembers applied migrations like the real table does. */
function fakeClient(failOn?: string) {
  const applied: { name: string; sha256: string }[] = [];
  const texts: string[] = [];
  const client = {
    query(text: string, values: [string, string] = ['', '']) {
      texts.push(text);
      if (text === failOn) return Promise.reject(new Error('broken'));
      if (text.startsWith('insert')) applied.push({ name: values[0], sha256: values[1] });
      return Promise.resolve({ rows: text.startsWith('select name') ? [...applied] : [] });
    },
  } as unknown as Client;
  return { client, texts };
}

describe('migrate', () => {
  it('applies only what is missing, in order', async () => {
    const { client, texts } = fakeClient();

    expect(await migrate(client, [first])).toEqual(['0001_first.sql']);
    expect(await migrate(client, [first, second])).toEqual(['0002_second.sql']);
    expect(await migrate(client, [first, second])).toEqual([]);
    expect(texts.filter((text) => text === first.sql)).toHaveLength(1);
    expect(texts[0]).toContain('pg_advisory_lock');
  });

  it('rolls back a migration that fails and does not run the next one', async () => {
    const { client, texts } = fakeClient(first.sql);

    await expect(migrate(client, [first, second])).rejects.toThrow('0001_first.sql failed');
    expect(texts.at(-1)).toBe('rollback');
    expect(texts).not.toContain(second.sql);
  });

  it.each<[string, Migration[], string]>([
    ['was changed after it was applied', [{ ...first, sql: 'other' }, second], 'was changed'],
    ['is missing in this version', [first], 'already has the migration 0002_second.sql'],
    [
      'was added before an applied one',
      [first, { name: '0002_between.sql', sql: '' }, second],
      'already has the migration 0002_second.sql',
    ],
  ])('stops when a migration %s', async (_, migrations, message) => {
    const { client } = fakeClient();
    await migrate(client, [first, second]);

    await expect(migrate(client, migrations)).rejects.toThrow(message);
  });
});

describe('readMigrations', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'kikey-migrations-'));
  });
  afterEach(() => rm(folder, { recursive: true }));

  const read = async (...names: string[]) => {
    for (const name of names) await writeFile(join(folder, name), `-- ${name}`);
    return readMigrations(pathToFileURL(`${folder}/`));
  };

  it('reads the files in order', async () => {
    expect(await read('0002_b.sql', '0001_a.sql')).toEqual([
      { name: '0001_a.sql', sql: '-- 0001_a.sql' },
      { name: '0002_b.sql', sql: '-- 0002_b.sql' },
    ]);
  });

  it.each([
    ['a gap', ['0001_a.sql', '0003_c.sql']],
    ['the same number twice', ['0001_a.sql', '0001_b.sql']],
    ['another kind of file', ['0001_a.sql', '0002_notes.txt']],
  ])('refuses %s', async (_, names) => {
    await expect(read(...names)).rejects.toThrow('Expected a migration named');
  });
});

describe('connectionConfig', () => {
  const env = {
    PGHOST: 'db',
    PGDATABASE: 'kikey',
    KIKEY_APP_PASSWORD: 'secret',
    PGUSER: 'postgres',
  };

  it('takes the role from the code and not from the environment', () => {
    expect(connectionConfig('kikey_app', env)).toMatchObject({
      user: 'kikey_app',
      password: 'secret',
    });
  });

  it('names a missing variable', () => {
    expect(() => connectionConfig('kikey_owner', env)).toThrow('KIKEY_OWNER_PASSWORD is not set');
  });
});
