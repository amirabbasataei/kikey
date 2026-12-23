/**
 * Proves tenant isolation in a real PostgreSQL. The tests per table read the list of tables from the
 * database, so a new company table is covered as soon as `createCompany` adds a row to it.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { count, eq, sql } from 'drizzle-orm';
import { Client, Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectionConfig, type DatabaseRole } from './connectionConfig.ts';
import { Database, type CompanyTransaction } from './database.ts';
import { migrateDatabase } from './migrations.ts';
import { auditLog, companies, memberships, users } from './schema.ts';

/** One connection, so that every transaction reuses what the one before it left behind. */
const database = new Database(new Pool({ ...connectionConfig('kikey_app'), max: 1 }));

const owner = await connect('kikey_owner');
const companyTables = await listCompanyTables();

let ours: string;
let theirs: string;

beforeAll(async () => {
  ours = await createCompany('شرکت ما');
  theirs = await createCompany('شرکت دیگر');
});

afterAll(async () => {
  await database.onApplicationShutdown();
  await owner.end();
});

async function connect(role: DatabaseRole): Promise<Client> {
  const client = new Client(connectionConfig(role));
  await client.connect();
  return client;
}

async function listCompanyTables(): Promise<{ name: string; key: string }[]> {
  const { rows } = await owner.query<{ name: string; key: string }>(
    `select c.relname as name, a.attname as key
       from pg_class c
       join pg_attribute a on a.attrelid = c.oid and not a.attisdropped
      where c.relnamespace = 'public'::regnamespace
        and c.relkind in ('r', 'p')
        and a.attname = case c.relname when 'companies' then 'id' else 'company_id' end
      order by c.relname`,
  );
  return rows;
}

async function createUser(): Promise<string> {
  const phone = `+98912${randomInt(1e6, 1e7)}`;
  const [user] = await database.withoutCompany(({ db }) =>
    db.insert(users).values({ phone }).returning({ id: users.id }),
  );
  if (!user) throw new Error('The user was not created');
  return user.id;
}

/** A company with at least one row in every company table. */
async function createCompany(name: string): Promise<string> {
  const id = randomUUID();
  const userId = await createUser();
  await database.withCompany(id, async ({ db }) => {
    await db.insert(companies).values({ id, name });
    await db.insert(memberships).values({ companyId: id, userId, role: 'owner' });
    await db.insert(auditLog).values({
      companyId: id,
      actorUserId: userId,
      action: 'company.create',
      targetType: 'company',
      targetId: id,
      after: { name },
    });
  });
  return id;
}

/** The PostgreSQL error code of work that must fail. */
async function errorCode(companyId: string, work: (tx: CompanyTransaction) => Promise<unknown>) {
  const error: unknown = await database.withCompany(companyId, work).then(
    () => new Error('The database accepted it'),
    (reason: unknown) => reason,
  );
  return error instanceof Error && 'code' in error ? error.code : error;
}

/** Both "permission denied" and "new row violates row-level security policy". */
const REFUSED = '42501';

it('finds the company tables', () => {
  expect(companyTables.map(({ name }) => name)).toEqual(
    expect.arrayContaining(['audit_log', 'companies', 'memberships']),
  );
});

describe.each(companyTables)('$name', ({ name, key }) => {
  const table = sql.identifier(name);
  const column = sql.identifier(key);
  const rowsOf = (tx: Pick<CompanyTransaction, 'db'>, companyId: string) =>
    tx.db.$count(sql`${table}`, sql`${column} = ${companyId}`);

  it('shows a company its own rows only', async () => {
    // Fails for a new table until createCompany fills it.
    expect(await database.withCompany(theirs, (tx) => rowsOf(tx, theirs))).toBeGreaterThan(0);

    expect(await database.withCompany(ours, (tx) => rowsOf(tx, theirs))).toBe(0);
    expect(
      await database.withCompany(ours, (tx) =>
        tx.db.$count(sql`${table}`, sql`${column} <> ${ours}`),
      ),
    ).toBe(0);
  });

  it('shows nothing when the company is not set', async () => {
    expect(await database.withoutCompany((tx) => tx.db.$count(sql`${table}`))).toBe(0);
  });

  it.each([
    ['update', sql`update ${table} set ${column} = ${column}`],
    ['delete', sql`delete from ${table}`],
  ])('does not let another company %s rows', async (_, statement) => {
    const before = await database.withCompany(theirs, (tx) => rowsOf(tx, theirs));

    const result = await database
      .withCompany(ours, ({ db }) => db.execute(sql`${statement} where ${column} = ${theirs}`))
      .catch((error: unknown) => error);

    // Either no row matched, or the API may not run this statement on this table at all.
    if (result instanceof Error) expect(result).toMatchObject({ code: REFUSED });
    else expect(result).toMatchObject({ rowCount: 0 });
    expect(await database.withCompany(theirs, (tx) => rowsOf(tx, theirs))).toBe(before);
  });

  it('enables and forces row-level security', async () => {
    const { rows } = await owner.query(
      'select relrowsecurity, relforcerowsecurity from pg_class where oid = $1::regclass',
      [name],
    );
    expect(rows).toEqual([{ relrowsecurity: true, relforcerowsecurity: true }]);
  });

  it('also limits the owner of the tables', async () => {
    const { rows } = await owner.query(`select 1 from ${owner.escapeIdentifier(name)}`);
    expect(rows).toEqual([]);
  });
});

describe('writing for another company', () => {
  it('refuses a new row', async () => {
    const userId = await createUser();
    const other = randomUUID();

    expect(
      await errorCode(ours, ({ db }) =>
        db.insert(memberships).values({ companyId: theirs, userId, role: 'owner' }),
      ),
    ).toBe(REFUSED);
    expect(
      await errorCode(ours, ({ db }) =>
        db.insert(auditLog).values({ companyId: theirs, action: 'x', targetType: 'x' }),
      ),
    ).toBe(REFUSED);
    expect(
      await errorCode(ours, ({ db }) => db.insert(companies).values({ id: other, name: 'x' })),
    ).toBe(REFUSED);
  });

  it('refuses to move a row to another company', async () => {
    expect(
      await errorCode(ours, ({ db }) =>
        db.update(memberships).set({ companyId: theirs }).where(eq(memberships.companyId, ours)),
      ),
    ).toBe(REFUSED);
  });

  it('refuses a new row when the company is not set', async () => {
    await expect(
      database.withoutCompany(({ db }) =>
        db.insert(auditLog).values({ companyId: ours, action: 'x', targetType: 'x' }),
      ),
    ).rejects.toMatchObject({ code: REFUSED });
  });
});

describe('the company setting', () => {
  const visible = () =>
    database.withoutCompany(({ db }) => db.select({ rows: count() }).from(companies));

  it('ends with the transaction, on the same connection', async () => {
    await database.withCompany(ours, () => Promise.resolve());
    expect(await visible()).toEqual([{ rows: 0 }]);
  });

  it('ends with a transaction that failed', async () => {
    await expect(
      database.withCompany(ours, () => Promise.reject(new Error('failed'))),
    ).rejects.toThrow('failed');
    expect(await visible()).toEqual([{ rows: 0 }]);
  });
});

it('keeps nothing of a transaction that failed', async () => {
  await expect(
    database.withCompany(ours, async ({ db }) => {
      await db.insert(auditLog).values({ companyId: ours, action: 'lost', targetType: 'x' });
      throw new Error('failed');
    }),
  ).rejects.toThrow('failed');

  const rows = await database.withCompany(ours, ({ db }) =>
    db.select().from(auditLog).where(eq(auditLog.action, 'lost')),
  );
  expect(rows).toEqual([]);
});

it('has no foreign key between company tables without the company', async () => {
  const keys = new Map(companyTables.map(({ name, key }) => [name, key]));
  const { rows } = await owner.query<{ from: string; to: string; pairs: string[] }>(
    `select f.conrelid::regclass::text as from, f.confrelid::regclass::text as to,
            array(select a.attname || '=' || b.attname
                    from unnest(f.conkey, f.confkey) as k (a, b)
                    join pg_attribute a on a.attrelid = f.conrelid and a.attnum = k.a
                    join pg_attribute b on b.attrelid = f.confrelid and b.attnum = k.b) as pairs
       from pg_constraint f
      where f.contype = 'f' and f.connamespace = 'public'::regnamespace`,
  );
  expect(rows.length).toBeGreaterThan(0);

  const wrong = rows.filter(({ from, to, pairs }) => {
    const [fromKey, toKey] = [keys.get(from), keys.get(to)];
    return fromKey && toKey && !pairs.includes(`${fromKey}=${toKey}`);
  });
  expect(wrong).toEqual([]);
});

describe('the database roles', () => {
  it('have no special rights and do not contain each other', async () => {
    const { rows } = await owner.query(
      `select rolname from pg_roles r
        where rolname like 'kikey%'
          and not (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)
          and not exists (select from pg_auth_members m where r.oid in (m.member, m.roleid))
        order by rolname`,
    );
    expect(rows.map(({ rolname }: { rolname: string }) => rolname)).toEqual([
      'kikey_app',
      'kikey_owner',
      'kikey_platform',
    ]);
  });

  it('let only the owner own objects', async () => {
    const { rows } = await owner.query(
      `select relname from pg_class
        where relnamespace = 'public'::regnamespace
          and relowner <> 'kikey_owner'::regrole`,
    );
    expect(rows).toEqual([]);
  });

  it('let nobody call a function without permission', async () => {
    const { rows } = await owner.query(
      `select p.oid::regprocedure::text as function
         from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as acl
        where p.pronamespace = 'public'::regnamespace and acl.grantee = 0`,
    );
    expect(rows).toEqual([]);
  });

  it.each([
    ['change the audit log', 'update audit_log set action = action'],
    ['delete from the audit log', 'delete from audit_log'],
    ['empty a table', 'truncate memberships'],
    ['delete a company', 'delete from companies'],
    ['read the list of migrations', 'select from schema_migrations'],
    ['create a table', 'create table extra ()'],
    ['create a temporary table', 'create temporary table extra ()'],
    ['switch off row-level security', 'alter table memberships disable row level security'],
    ['become the owner', 'set role kikey_owner'],
  ])('do not let the API %s', async (_, statement) => {
    expect(await errorCode(ours, ({ db }) => db.execute(sql.raw(statement)))).toBe(REFUSED);
  });

  it('let the platform role read companies but not their people', async () => {
    const platform = await connect('kikey_platform');
    try {
      const { rows } = await platform.query('select id from companies where id in ($1, $2)', [
        ours,
        theirs,
      ]);
      expect(rows).toHaveLength(2);
      for (const table of ['users', 'memberships', 'audit_log']) {
        await expect(platform.query(`select from ${table}`)).rejects.toMatchObject({
          code: REFUSED,
        });
      }
      await expect(platform.query('update companies set name = name')).rejects.toMatchObject({
        code: REFUSED,
      });
    } finally {
      await platform.end();
    }
  });
});

it('applies no migration a second time', async () => {
  expect(await migrateDatabase()).toEqual([]);
});
