create table audit_log (
  company_id uuid not null references companies (id),
  -- Ordered by time, so the primary key also serves "the newest entries of a company".
  id uuid not null default uuidv7(),
  -- Null when the system acted and not a person.
  actor_user_id uuid references users (id),
  action text not null check (action <> ''),
  target_type text not null check (target_type <> ''),
  target_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now(),
  primary key (company_id, id)
);

alter table audit_log enable row level security;
alter table audit_log force row level security;

create policy company_isolation on audit_log
  using (company_id = (select current_company_id()))
  with check (company_id = (select current_company_id()));

-- Append-only: no update and no delete.
grant select, insert on audit_log to kikey_app;
