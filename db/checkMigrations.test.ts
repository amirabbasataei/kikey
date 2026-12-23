import { is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { readMigrations } from '../apps/api/src/database/migrations.ts';
import * as schema from '../apps/api/src/database/schema.ts';
import { checkMigrations } from './checkMigrations.ts';

const realMigrations = await readMigrations();

/** Problems of one more migration after the real ones. */
async function problemsOf(sql: string): Promise<string[]> {
  const { problems } = await checkMigrations([...realMigrations, { name: 'new.sql', sql }]);
  return problems.map((problem) => problem.replace('new.sql: ', ''));
}

const columns = `
  company_id uuid not null references companies (id),
  id uuid not null default uuidv7(),
  primary key (company_id, id)`;
const policy = `create policy company_isolation on kiosks
  using (company_id = (select current_company_id()))
  with check (company_id = (select current_company_id()));`;
const security = `
  alter table kiosks enable row level security;
  alter table kiosks force row level security;`;
const goodTable = `create table kiosks (${columns}); ${security} ${policy}`;

describe('the migrations of this repository', () => {
  it('keep companies apart', async () => {
    expect((await checkMigrations(realMigrations)).problems).toEqual([]);
  });

  it('have the same columns as the Drizzle schema', async () => {
    const { tables } = await checkMigrations(realMigrations);
    const inMigrations = Object.fromEntries(
      [...tables].map(([name, table]) => [name, Object.fromEntries(table.columns)]),
    );
    const inDrizzle = Object.fromEntries(
      Object.values(schema)
        .filter((value) => is(value, PgTable))
        .map((table) => {
          const config = getTableConfig(table);
          return [
            config.name,
            Object.fromEntries(
              config.columns.map((column) => [
                column.name,
                {
                  type: column.getSQLType().replace('timestamp with time zone', 'timestamptz'),
                  notNull: column.notNull,
                },
              ]),
            ),
          ];
        }),
    );
    expect(inDrizzle).toEqual(inMigrations);
  });
});

describe('a good migration', () => {
  it.each([
    ['a new table', goodTable],
    [
      'a foreign key that includes the company',
      `${goodTable}
       alter table audit_log add column kiosk_id uuid;
       alter table audit_log add foreign key (company_id, kiosk_id) references kiosks (company_id, id);`,
    ],
    [
      'a read policy for the platform',
      `${goodTable} create policy platform_read on kiosks for select to kikey_platform using (true);`,
    ],
    [
      'a restrictive policy',
      `${goodTable} create policy narrower on kiosks as restrictive using (id is not null);`,
    ],
    [
      'a security definer function with a fixed search path',
      `create function find_user(phone_number text) returns uuid
         language sql stable security definer set search_path = public, pg_temp
         as $$ select id from users where phone = phone_number $$;
       grant execute on function find_user(text) to kikey_app;`,
    ],
    [
      'a view that applies the policies to the reader',
      'create view names with (security_invoker = true) as select name from companies;',
    ],
  ])('may contain %s', async (_, sql) => {
    expect(await problemsOf(sql)).toEqual([]);
  });
});

describe('a bad migration is refused', () => {
  it.each([
    [
      'no row-level security',
      `create table kiosks (${columns}); ${policy}`,
      'does not enable row-level security',
    ],
    [
      'row-level security that is not forced',
      `create table kiosks (${columns}); alter table kiosks enable row level security; ${policy}`,
      'does not force row-level security',
    ],
    ['no policy', `create table kiosks (${columns}); ${security}`, 'needs the policy'],
    [
      'a policy that lets everything through',
      `create table kiosks (${columns}); ${security}
       create policy company_isolation on kiosks using (true);`,
      'needs the policy',
    ],
    [
      'a policy without a check on new rows',
      `create table kiosks (${columns}); ${security}
       create policy company_isolation on kiosks using (company_id = (select current_company_id()))
         with check (true);`,
      'needs the policy',
    ],
    [
      'a second policy that opens the table',
      `${goodTable} create policy extra on kiosks for select using (true);`,
      'must be restrictive',
    ],
    [
      'a second policy for the role of the API',
      `${goodTable} create policy extra on kiosks for select to kikey_app using (true);`,
      'must be restrictive',
    ],
    [
      'row-level security that is switched off later',
      'alter table memberships disable row level security;',
      'memberships does not enable row-level security',
    ],
    [
      'forced policies that are switched off later',
      'alter table memberships no force row level security;',
      'memberships does not force row-level security',
    ],
    [
      'a policy that is dropped later',
      'drop policy company_isolation on audit_log;',
      'audit_log needs the policy',
    ],
    [
      'company_id that is added to a table without policies',
      'alter table users add column company_id uuid not null;',
      'global table but has company_id',
    ],
    ['a forgotten company_id', 'create table kiosks (id uuid primary key);', 'has no company_id'],
    [
      'a company_id that can be null',
      goodTable
        .replace('company_id uuid not null', 'company_id uuid')
        .replace('primary key (company_id, id)', 'unique (company_id, id)'),
      'must be not null',
    ],
    [
      'a company_id without a foreign key',
      goodTable.replace('references companies (id)', ''),
      'needs a foreign key to companies',
    ],
    [
      'a foreign key without the company',
      `${goodTable} alter table audit_log add column kiosk_id uuid references kiosks (id);`,
      'must include the company',
    ],
    [
      'a foreign key that pairs the company with another column',
      `${goodTable} alter table audit_log add column kiosk_id uuid;
       alter table audit_log add foreign key (company_id, kiosk_id) references kiosks (id, company_id);`,
      'must include the company',
    ],
    [
      'a function that runs as its owner without a search path',
      `create function f() returns uuid language sql security definer as $$ select id from users $$;`,
      'set search_path',
    ],
    [
      'another definition of the current company',
      `create or replace function current_company_id() returns uuid language sql stable
         return '00000000-0000-0000-0000-000000000000'::uuid;`,
      'must stay exactly',
    ],
    ['a view that runs as its owner', 'create view v as select id from users;', 'security_invoker'],
    ['truncate, which ignores policies', 'grant truncate on users to kikey_app;', 'only select'],
    ['all permissions', 'grant all on users to kikey_app;', 'only select'],
    ['permissions for everyone', 'grant select on users to public;', 'never to public'],
    [
      'permissions for a whole schema',
      'grant select on all tables in schema public to kikey_app;',
      'never for a whole schema',
    ],
    ['a cascade', 'drop table memberships cascade;', 'cascade'],
    ['code that it cannot see into', 'do $$ begin execute $x$ select 1 $x$; end $$;', 'DoStmt'],
    ['a syntax error', 'create tabel kiosks ();', 'syntax error'],
    [
      'a syntax error inside a function',
      'create function f() returns uuid language sql as $$ selec 1 $$;',
      'syntax error',
    ],
    [
      'a syntax error inside a PL/pgSQL function',
      'create function f() returns void language plpgsql as $$ begin retrun; end $$;',
      'syntax error',
    ],
  ])('for %s', async (_, sql, expected) => {
    expect((await problemsOf(sql)).join('\n')).toContain(expected);
  });
});
