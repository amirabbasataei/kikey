-- Runs once, as the superuser, when the database volume is empty. It creates the roles of section
-- 5.1 in PLAN.md. Everything else is a numbered migration, which runs as kikey_owner.
--
-- The passwords come from the environment of the db service. Changing them later in .env does not
-- change them here: use ALTER ROLE.

\getenv owner_password KIKEY_OWNER_PASSWORD
\getenv app_password KIKEY_APP_PASSWORD
\getenv platform_password KIKEY_PLATFORM_PASSWORD

create role kikey_owner login nosuperuser nobypassrls nocreaterole nocreatedb password :'owner_password';
create role kikey_app login nosuperuser nobypassrls nocreaterole nocreatedb password :'app_password';
create role kikey_platform login nosuperuser nobypassrls nocreaterole nocreatedb password :'platform_password';

-- The owner of the database can also create objects in the schema "public". Nobody else can.
alter database :"DBNAME" owner to kikey_owner;
revoke all on database :"DBNAME" from public;
grant connect on database :"DBNAME" to kikey_app, kikey_platform;
