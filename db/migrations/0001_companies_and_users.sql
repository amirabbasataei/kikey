-- A new function can be called by everyone unless this is revoked. Each function grants it by name.
alter default privileges revoke execute on functions from public;

-- The company of the running transaction. It is null when nothing is set, so that a policy that
-- compares with it matches no rows. The setting becomes '' after the first transaction that used it.
create function current_company_id() returns uuid
  language sql stable
  return nullif(current_setting('app.company_id', true), '')::uuid;

grant execute on function current_company_id() to kikey_app, kikey_platform;

create table companies (
  id uuid primary key default uuidv7(),
  name text not null check (name <> ''),
  created_at timestamptz not null default now()
);

alter table companies enable row level security;
alter table companies force row level security;

-- In this table the row's own id is the company key.
create policy company_isolation on companies
  using (id = (select current_company_id()))
  with check (id = (select current_company_id()));

-- The platform panel lists all companies.
create policy platform_read on companies for select to kikey_platform using (true);

grant select, insert, update on companies to kikey_app;
grant select on companies to kikey_platform;

-- Global: one person can belong to several companies.
create table users (
  id uuid primary key default uuidv7(),
  -- International format, for example +989121234567.
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  created_at timestamptz not null default now()
);

grant select, insert, update on users to kikey_app;

-- One row per role, because one person can hold several roles in a company.
create table memberships (
  company_id uuid not null references companies (id),
  user_id uuid not null references users (id),
  role text not null check (role in ('employee', 'manager', 'hr', 'finance', 'owner')),
  created_at timestamptz not null default now(),
  primary key (company_id, user_id, role)
);

create index memberships_user_id_idx on memberships (user_id);

alter table memberships enable row level security;
alter table memberships force row level security;

create policy company_isolation on memberships
  using (company_id = (select current_company_id()))
  with check (company_id = (select current_company_id()));

grant select, insert, update, delete on memberships to kikey_app;
