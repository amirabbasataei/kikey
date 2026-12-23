# Decisions

Newest first. Each entry says what was decided and why, so that a later session can tell whether the reason still holds.

## Phase 1

**The API chooses its database role in code.** `PGUSER` is ignored, so a wrong setting cannot make the API connect as the owner of the tables. Each service gets only the password of its own role.

**`Database` in `apps/api` is the only way to the database.** `withCompany` needs a company ID, and `withoutCompany` sees only global tables. Lint refuses `pg` and the Drizzle driver outside `src/database`.

**The isolation check uses PostgreSQL's own parser, `libpg-query`.** It is an npm package without a server, and also finds syntax errors, which nothing else on the development machine would. It refuses every kind of statement that it does not know, so a new kind needs a deliberate change in `db/checkMigrations.ts`. It cannot tell whether a migration really runs. Open decision 3 (PGlite) stays at its default, no.

**The policy `company_isolation` is the same in every table, word for word.** The check compares the parsed SQL. Another policy must be restrictive, or read-only for `kikey_owner` or `kikey_platform`.

**Lookups before the company is known will read through a policy for `kikey_owner`.** Forced row-level security also applies to `SECURITY DEFINER` functions of the owner. From Phase 2, a table that needs such a lookup gets a `for select to kikey_owner` policy, so no role has to bypass row-level security.

**Our own migration runner, about 60 lines.** Drizzle's runner needs files that its generator creates, and we write the SQL by hand. Ours refuses a migration that was changed after it was applied. A database that is newer than the code is also refused, which matters for rolling back in Phase 13.

**`apps/api/src/database/schema.ts` repeats the columns for typed queries.** A test compares it with the migrations.

**One membership row per role.** One person can hold several roles in a company, so the key is company, user and role.

**IDs are UUID version 7, created by PostgreSQL.** They are ordered by time, so new rows stay together in the index.

**Phone numbers are stored in international format**, such as `+989121234567`, and the database checks it.

**PostgreSQL 18, not 19.** Version 19.0 is new, and the parser follows version 18.

**The database sorts by character code (`C.UTF-8`, built in).** Sorting then never changes with the operating system of the image, which could damage indexes. Lists of Persian names must ask for a Persian collation, such as `fa-x-icu`.

**The worker already runs, without jobs.** It has the same health check as the API. The job queue arrives with the first job in Phase 8.

**Tests have their own Compose project, `kikey-test`, with the database in memory.** They cannot touch development data.

**Database errors lose their values before they leave `Database`.** Drizzle and PostgreSQL put parameters and rows into error messages, and unexpected errors are logged.

## Phase 0

**Dark theme with the ring and the weekly bars.** Approved by the owner on 23 December 2026, after rejecting three directions with a horizontal day line. Details are in [design/README.md](design/README.md).

**The finance sections are light on a desktop, whoever opens them.** The owner chose light tables with a dark side menu. The section decides and not the role, so the same page always looks the same.

**One management app for all roles, separate from the employee app.** Middle managers work on a phone, finance on a desktop, and the CEO on both. The platform panel becomes its own app in Phase 14, because its users, sign-in and database role are different.

**Punching is a setting per person with effective dates.** In the pilot, managers and the CEO do not punch, but that is not true for every company. Effective dates keep earlier months unchanged.

**"Waited more than one working day" means that a full working day has passed after the day of the request.** A request from Monday reaches the CEO's default list on Wednesday. Counting whole days is easier to predict than counting hours, and works for flexible hours.

**A decision is stored at once and applied after the undo time.** Holding it only on the phone would lose it when the app closes.

**Tailwind's own colors are turned off.** Only the tokens in `packages/ui` exist, so a screen cannot drift from the design. A test checks the contrast of every pair of text and ground in both themes.

**Vazirmatn comes from the npm package `@fontsource-variable/vazirmatn`.** Vite copies the font files into each app, so nothing loads from another server.

**TypeScript 6.0.3 instead of 7.** typescript-eslint 8.77 supports TypeScript below 6.1. Type-aware lint is worth more to us than the newer compiler. Move to 7 when typescript-eslint supports it.

**No accessibility lint plugin yet.** `eslint-plugin-jsx-a11y` 6.10 does not support ESLint 10. Accessibility is covered by component tests and the design review until it does.

**Workspace packages are read from source, except in the API build.** The `@kikey/source` export condition points to `src`. Type checks, tests and Vite use it, so nothing has to be built first. The compiled API runs in plain Node.js and uses `dist`.

**Relative imports include the `.ts` or `.tsx` extension.** The same import then works in Vite, Vitest, Node.js and `tsc`, which rewrites it to `.js` in the build output.

**Import path case is checked by `import-x/no-unresolved` in strict mode.** Tested with a deliberately wrong path on Windows, where the file system would have accepted it.

**The brand file is `packages/contracts/src/brand.ts`.** The API and all front ends already depend on this package. Vite fills the name into `index.html`. The domain is the reserved placeholder `kikey.example` until open decision 1 is settled.
