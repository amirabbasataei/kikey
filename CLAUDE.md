# Kikey

Multi-tenant attendance, leave and payslip service for Iranian companies. [PLAN.md](PLAN.md) is the source of truth for scope, design and phases. This file holds the rules that apply to every session. Section numbers refer to PLAN.md.

## Session protocol (section 3)

- Work on one phase per session, in the order of its build list. Do not start the next phase.
- At the start, ask for the owner's results from the previous phase if they are not recorded, and fix failures first.
- At the end: `npm run check` passes, `docs/verify/phase-NN.md` exists if the phase has owner checks, the status table in PLAN.md and `docs/decisions.md` are up to date, and the work is committed locally. Push only when the owner asks.
- If a phase does not fit, stop at a complete item and list the leftovers under the phase in PLAN.md.

## Two machines

- Sessions run on Windows Server. **Docker and PostgreSQL are not available here and must not be installed.**
- Never report Docker or database checks as passed. Report them as **waiting for the owner**.
- Owner checks run on macOS and need only Docker and Git. Write their commands for zsh.
- npm scripts must work on Windows, macOS and Linux, so they contain no shell-specific syntax.
- Containers start scripts with `sh script.sh`, because Windows may not record the executable bit.
- Do not publish local ports 5000 or 7000. Every published port can be changed in `.env`.
- Write only `.env.example`. Never create or edit `.env`.

## Commands

| Command                                                  | Does                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci`                                                 | Clean install from the lock file                                                                                                   |
| `npm run check`                                          | Format check, lint, types, migration check, unit tests, builds                                                                     |
| `npm run format`                                         | Fix formatting                                                                                                                     |
| `npx vitest run <path>`                                  | Run one test file                                                                                                                  |
| `npm run dev:employee`, `dev:admin`, `dev:kiosk`         | Vite dev servers on ports 5173, 5174 and 5175                                                                                      |
| `npm run check:migrations`                               | Tenant isolation check of `db/migrations`                                                                                          |
| `npm run build`, then `npm start --workspace @kikey/api` | Run the API on `PORT`, 3000 by default. Needs `PGHOST`, `PGDATABASE` and `KIKEY_APP_PASSWORD`, and is unhealthy without a database |

## Code layout

- `packages/core`: pure functions only. No dependencies, database, network, clock or browser access. Lint enforces the imports. Put as much business logic as possible here.
- `packages/contracts`: Zod schemas shared by the API and the forms, and the brand file.
- `packages/ui`: design tokens, right-to-left components, Persian formatting.
- `apps/api`: NestJS. The front ends are React with Vite:
  - `apps/employee`: employee app, for people who punch. Phone only.
  - `apps/admin`: management app, for middle managers, HR, finance and the CEO. Bottom tabs on a phone, side menu on a desktop.
  - `apps/kiosk`: door tablet.
  - The platform panel for us, the vendor, becomes a separate app in Phase 14.
- `db/migrations`: numbered SQL files, applied in order. Never change one that was applied. Update `apps/api/src/database/schema.ts` with it. `db/init` creates the roles, once.
- `db/checkMigrations.ts`: the static isolation check. It refuses statements that it does not know.
- `deploy/` and `compose*.yaml`: images and services. Both Dockerfiles list every workspace's `package.json`.
- The product name, logo, app icons and domains exist only in `packages/contracts/src/brand.ts`. Never hard-code them anywhere else.

Conventions:

- Relative imports include the real extension (`./health.ts`, `./App.tsx`) and the exact letter case. Linux cares about case, and lint checks it.
- Type checks, tests and Vite read workspace packages from source through the `@kikey/source` export condition. Only the API build uses their `dist`, so `packages/*` are listed before `apps/*` in the root `workspaces`.
- In `apps/api`, a class that Nest injects through a constructor needs a normal import. `import type` erases it, and injection fails at runtime.
- Dependency versions are exact. TypeScript stays below 6.1 until typescript-eslint supports 7.
- Screens use the components and color tokens of `packages/ui`. Tailwind's own colors are turned off. Show numbers and times with its `format*` functions.
- Tests sit next to the code as `*.test.ts` or `*.test.tsx`. Tests that need PostgreSQL are `*.integration.test.ts` and run only on the owner's machine.
- All database access goes through `withCompany` or `withoutCompany` of the `Database` class. For a new company table, add a row in `createCompany` of `isolation.integration.test.ts`.
- Check the official documentation of a library instead of relying on memory.

## Rules for every feature (section 5)

**Tenant isolation (5.1).** Every company-owned table has `company_id`, row-level security enabled **and forced**, and foreign keys that include `company_id`. Requests run in a transaction with a transaction-local company setting. The app uses `kikey_app`, never `kikey_owner`. Lookups before the company is known go through narrow `SECURITY DEFINER` functions with a fixed `search_path`.

**Punches (5.4).** `punches` is append-only. Corrections are separate approved records. Daily results are derived and can always be recalculated. Rules have effective dates. A locked month is a snapshot and is never recalculated silently.

**Time (5.5).** Timestamps in UTC, durations in whole minutes, conversion through `Asia/Tehran` and never a fixed offset. Dates are stored as ISO and shown in Jalali. Reporting months are Jalali months.

**Text (5.5).** Right-to-left, with Persian digits. Inputs accept Persian, Arabic and Latin digits. Normalize ي/ی and ك/ک before saving or searching.

**Who sees what (5.10).** The role decides which sections of the management app appear, but permissions stay enforced by the API. A middle manager gets only their own team. Whether a person must punch is a setting per person with effective dates, not a result of the role. People who do not punch are never late or absent and are left out of attendance counts, shortfall, extra time and timesheets, but they have leave and payslips.

**Work rules are data (5.6).** The pilot company is a preset, never a special case in code. Lateness is reported and never deducted a second time. The ring and the weekly bars take the required time from the employee's rule, never from a constant.

**Minutes, not money.** Kikey does not calculate salary, insurance or tax.

**Security (5.7).** Every endpoint declares its permission. Cookies are secure, HTTP-only and same-site, with CSRF protection. Logs never contain one-time codes, national IDs, payslip content or full phone numbers. Fonts, scripts and icons are self-hosted: no CDN and no foreign service at runtime.

**Design (5.9).** Follow `docs/design/README.md` and the approved screens in `docs/design/directions.html`. Dark theme, with a light work area only in the finance sections on a desktop. The signature elements are the ring and the weekly bars. One main action per screen. Color marks exceptions, not routine, and never carries meaning alone. Contrast of at least 4.5:1, touch targets of at least 44 pixels, visible focus, reduced motion respected. Review real screens on phones (360×640 and 390×844) and desktops (1280 and 1440 pixels wide), plus a look at 768, with long names, 55 people of whom 50 punch, and empty, error and offline states. Counts must add up.

The definition of done is in section 8.
