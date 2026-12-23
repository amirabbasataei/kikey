import { eq } from 'drizzle-orm';
import { DatabaseError, type Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { Database } from './database.ts';
import { users } from './schema.ts';

const companyId = '01937b1e-0000-7000-8000-00000000000a';

/** Records what a real PostgreSQL would receive, and fails on the statements in `failures`. */
function fakeDatabase(failures: Record<string, Error> = {}) {
  const queries: { text: string; values: unknown[] }[] = [];
  let status = 'I';
  const release = vi.fn();
  const client = {
    query: (query: string | { text: string }, values: unknown[] = []) => {
      const text = typeof query === 'string' ? query : query.text;
      queries.push({ text, values });
      const failure = Object.entries(failures).find(([start]) => text.startsWith(start))?.[1];
      if (failure) return Promise.reject(failure);
      if (text.startsWith('begin')) status = 'T';
      if (text === 'commit' || text === 'rollback') status = 'I';
      return Promise.resolve({ rows: [], rowCount: 0 });
    },
    getTransactionStatus: () => status,
    release,
  };
  const pool = {
    connect: () => Promise.resolve(client),
    query: client.query,
    end: vi.fn(),
  } as unknown as Pool;
  return {
    database: new Database(pool),
    queries,
    release,
    texts: () => queries.map((q) => q.text),
  };
}

describe('withCompany', () => {
  it('sets the company inside the transaction, before the first query', async () => {
    const { database, queries, release } = fakeDatabase();

    const result = await database.withCompany(companyId, async (tx) => {
      expect(tx.companyId).toBe(companyId);
      await tx.db.select().from(users);
      return 'done';
    });

    expect(result).toBe('done');
    expect(queries[0]?.text).toBe('begin');
    expect(queries[1]).toEqual({
      text: "select set_config('app.company_id', $1, true)",
      values: [companyId],
    });
    expect(queries[2]?.text).toContain('from "users"');
    expect(queries[3]?.text).toBe('commit');
    expect(queries).toHaveLength(4);
    expect(release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it.each(['', 'null', '1', `${companyId}'`, ` ${companyId}`])(
    'refuses %j before it connects',
    async (invalid) => {
      const { database, queries } = fakeDatabase();
      const work = vi.fn();

      await expect(database.withCompany(invalid, work)).rejects.toThrow('UUID');
      expect(work).not.toHaveBeenCalled();
      expect(queries).toEqual([]);
    },
  );

  it('does no work when the company cannot be set', async () => {
    const { database, texts } = fakeDatabase({ 'select set_config': new Error('lost') });
    const work = vi.fn();

    await expect(database.withCompany(companyId, work)).rejects.toThrow('lost');
    expect(work).not.toHaveBeenCalled();
    expect(texts().at(-1)).toBe('rollback');
  });

  it('rolls back and passes the error on when the work fails', async () => {
    const { database, texts, release } = fakeDatabase();
    const error = new Error('no leave left');

    await expect(database.withCompany(companyId, () => Promise.reject(error))).rejects.toBe(error);
    expect(texts().at(-1)).toBe('rollback');
    expect(texts()).not.toContain('commit');
    expect(release).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('uses a savepoint for a transaction inside the transaction', async () => {
    const { database, texts } = fakeDatabase();

    await database.withCompany(companyId, (tx) => tx.db.transaction(() => Promise.resolve()));

    expect(texts().filter((text) => text === 'begin' || text === 'commit')).toHaveLength(2);
    expect(texts()).toContain('savepoint sp1');
  });
});

it('withoutCompany never sets a company', async () => {
  const { database, texts } = fakeDatabase();

  await database.withoutCompany((tx) => tx.db.select().from(users));

  expect(texts().join()).not.toContain('set_config');
});

it('destroys a connection that could not leave its transaction', async () => {
  const { database, release } = fakeDatabase({ rollback: new Error('timeout') });

  await expect(
    database.withCompany(companyId, () => Promise.reject(new Error('failed'))),
  ).rejects.toThrow();
  expect(release).toHaveBeenCalledExactlyOnceWith(true);
});

it('gives the connection back when the transaction cannot start', async () => {
  const { database, release } = fakeDatabase({ begin: new Error('lost') });

  await expect(database.withoutCompany(() => Promise.resolve())).rejects.toThrow('lost');
  expect(release).toHaveBeenCalledOnce();
});

it('removes personal data from database errors, because errors are logged', async () => {
  const phone = '+989121234567';
  const failure = new DatabaseError('duplicate key value violates "users_phone_key"', 0, 'error');
  failure.code = '23505';
  failure.detail = `Key (phone)=(${phone}) already exists.`;
  const { database } = fakeDatabase({ select: failure });

  const error: unknown = await database
    .withoutCompany((tx) => tx.db.select().from(users).where(eq(users.phone, phone)))
    .catch((reason: unknown) => reason);

  expect(error).toBe(failure);
  expect(failure.code).toBe('23505');
  expect(JSON.stringify(failure) + String(failure.stack)).not.toContain(phone);
});
