# Kikey: Implementation Plan

Kikey (کی‌کِی, "who, when?") is a multi-tenant attendance, leave and payslip service for Iranian companies with 5 to 100 employees.

"Kikey" is the working name. The display name, domains and logo live in one brand config file, so renaming the product is a one-file change plus DNS.

**How to use this plan:** each phase is sized for one working session. To start one, say: *"Read PLAN.md and implement Phase N."*

---

## 1. Status

Update this table at the end of every session.

| Phase | Title | Status |
|---|---|---|
| 0 | Repository foundation | Code complete |
| 1 | Docker Compose, database and tenant isolation | Not started |
| 2 | Sign-in, roles and audit log | Not started |
| 3 | Company setup and employees | Not started |
| 4 | Kiosk and rotating QR | Not started |
| 5 | Employee PWA and punching | Not started |
| | **Milestone A: field test at a real door, with test data** | |
| 6 | Calendar and daily time engine | Not started |
| 7 | Work rules and holidays | Not started |
| 8 | Attendance days, dashboard and corrections | Not started |
| 9 | Leave and missions | Not started |
| 10 | Notifications | Not started |
| | **Milestone B: replaces the fingerprint device** | |
| 11 | Monthly timesheet and confirmation | Not started |
| 12 | Payslips | Not started |
| | **Milestone C: no more paper** | |
| 13 | Production hardening and pilot launch | Not started |
| | **Milestone D: pilot runs with real data** | |
| 14 | Platform panel and subscriptions | Not started |
| | **Milestone E: ready for a second customer** | |
| 15+ | Growth phases (section 9) | Not started |

Statuses:

- **Not started**
- **Code complete**: every check that can run on the development machine passes.
- **Verified**: the owner has also run the Docker and PostgreSQL checks, and they pass.

---

## 2. Product

### Problems to solve

These come from the first prospective customer, a company with 55 people and a CEO. 50 of them punch. The five middle managers and the CEO do not.

1. The fingerprint reader fails in winter, when skin is cold and dry. People try several times.
2. Every month, a timesheet is printed for each person who punches, to be signed.
3. Employees go to the finance office in person to ask for a printed payslip.
4. The existing alternative (Ding) is considered expensive and unattractive.

### What we build

| Who | App | Designed for | Gets |
|---|---|---|---|
| Employee | Employee app (PWA) | Phone | Punch in and out, see hours and balance, request leave, confirm the monthly timesheet, view payslips |
| Middle manager | Management app (PWA), own team only | Phone, because they are in meetings all day | Who is in, approvals, and arrival, lateness and absence notifications for their team |
| HR and finance officer | Management app | Desktop first, and usable on a phone | Employees, work rules, holidays, reports, month closing, payslip upload |
| CEO (owner role) | Management app, whole company | Desktop and phone, both complete | All of the above, plus roles and subscription |
| Platform admin (us) | Platform panel, a separate app (Phase 14) | Desktop | Companies, plans, activation and support |
| Door tablet | Kiosk page | Tablet | A QR code that changes every 15 seconds |

The employee app and the management app are installed separately and have different icons. Section 5.10 describes who sees what.

### Principles

- **Any company, not one company.** Work rules are data, never code. The pilot company is one preset.
- **Paperless is the selling point.** Competitors also offer QR attendance, so QR alone is not a differentiator.
- **Works in Iran as it is.** Domestic hosting, no GPS, no dependency on foreign services at runtime, and tolerance for internet outages.
- **Minutes, not money.** Kikey calculates time. Salary, insurance and tax stay in the customer's payroll software.
- **Every change leaves a trace.** Raw punches are never edited or deleted.

### Out of scope for version 1

Payroll calculation, native mobile apps, Bluetooth, GPS, face or fingerprint recognition, rotating shifts, and online payment.

---

## 3. Working constraints

### Two machines

| | Development machine (where sessions run) | Owner's machine |
|---|---|---|
| Operating system | Windows Server | macOS |
| Node.js 26, npm, Git | Yes | Only Git is required |
| Docker, PostgreSQL | **No, and they must not be installed** | Docker Desktop |
| Runs | Formatting, lint, type checks, unit tests, component tests, builds, static migration checks | Compose stack, migrations, database integration tests, end-to-end tests, tests on real phones |

Rules that follow from this:

1. A session never reports Docker or database checks as passed. It reports them as **waiting for the owner**.
2. The owner's checks need only Docker. Test runners live in containers.
3. Business logic goes in pure functions in `packages/core`, so most of it can be tested without a database.
4. Every phase that has owner checks ships `docs/verify/phase-NN.md`, with exact commands, expected results and what to send back on failure.
5. Owner commands are written for the macOS terminal (zsh). npm scripts must work on Windows, macOS and Linux, so they contain no shell-specific syntax.

Moving code between Windows, macOS and Linux containers causes predictable problems. Prevent them from Phase 0:

- `.gitattributes` forces LF line endings.
- Git on Windows may not record the executable bit. Containers start scripts with `sh script.sh`, or the Dockerfile sets the permission.
- Windows and macOS usually ignore letter case in file names, but Linux does not. Lint checks the case of import paths.
- Macs with Apple silicon build `arm64` images, while most servers need `amd64`. Every base image must support both. Production images are built explicitly for `linux/amd64`.
- Do not publish local ports 5000 or 7000, because macOS may use them for AirPlay. All published ports can be changed in `.env`.
- `.gitignore` includes `.DS_Store`.

### Session protocol

**Start**
1. Read this file and `CLAUDE.md`.
2. Ask for the owner's results from the previous phase, if they are not recorded. Fix any failures before adding features.
3. Work through the phase's build list in order. The items are sorted by importance.

**End**
1. Run `npm run check`. It must pass.
2. Write `docs/verify/phase-NN.md` if the phase has owner checks.
3. Update the status table and record important decisions in `docs/decisions.md`.
4. Commit locally. Push only when the owner asks.

If a phase does not fit in the session, stop at a complete item, keep `npm run check` passing, and list the leftovers under the phase. Do not start the next phase.

### Secrets

Sessions write only `.env.example`. The owner creates `.env` from it. `.env` is ignored by Git.

---

## 4. Architecture

```
 Employee app      Management app        Tablet       Platform panel
 (PWA, phone)   (PWA, phone and desktop) (kiosk)   (desktop, Phase 14)
      |                  |                  |                |
      +------------------+--- HTTPS --------+----------------+
                         |
                   web (Caddy)
          static files for each app
              and proxy for /api
                         |
                    api (NestJS)
                         |
      worker ------ db (PostgreSQL)
   (same image)     data + job queue
```

### Stack

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict mode | One language, with types shared from API to UI |
| Repository | npm workspaces | npm is already available, so no extra tool is needed |
| API | NestJS | Clear module structure for a growing product |
| Database | PostgreSQL with row-level security | Tenant isolation is enforced by the database as well as the code |
| Data access | Drizzle with reviewed SQL migrations | No separate engine binary to download, and it works well with row-level security |
| Background jobs | pg-boss | Uses PostgreSQL, so Redis is not needed |
| Front ends | React, Vite, Tailwind CSS | Static files suit offline use and need no Node server in production |
| Validation | Zod schemas in a shared package | The same rules apply in the API and in forms |
| Tests | Vitest, React Testing Library, Playwright | Playwright runs in a container on the owner's machine |
| Web server | Caddy | Static files, proxy and TLS in one small service |

Install the current stable versions in Phase 0, then lock them exactly. Check the official documentation for each library instead of relying on memory.

### Repository layout

```
apps/
  api/            NestJS: HTTP API and worker entry points
  employee/       Employee PWA
  admin/          Management app: managers, HR, finance and owner
  kiosk/          Door tablet page
  platform/       Platform panel, added in Phase 14
packages/
  core/           Pure logic: calendar, time engine, QR codes, leave, balances
  contracts/      Zod schemas and shared API types
  ui/             Design tokens, RTL components, Persian formatting
db/
  migrations/     Numbered SQL migrations
deploy/
  Dockerfile.api, Dockerfile.web, Caddyfile
docs/
  decisions.md, verify/, runbooks/
compose.yaml            Base services
compose.dev.yaml        Local ports and development settings
compose.test.yaml       Integration and end-to-end test runners
compose.prod.yaml       Production settings and backups
```

### Domains

`app.<domain>` (employee app), `admin.<domain>` (management app), `kiosk.<domain>` and, from Phase 14, `platform.<domain>`. Each one proxies its own `/api`, so cookies stay first-party and CORS is not needed.

### Compose services

| Service | Role |
|---|---|
| `db` | PostgreSQL with a named volume and a health check. Never exposed publicly. |
| `migrate` | Runs once, applies migrations with the owner role, then exits |
| `api` | Starts only after `migrate` succeeds |
| `worker` | Same image as `api` with a different command |
| `web` | Caddy with the built front ends |
| `backup` | Production only: scheduled encrypted backups |

Base images and the npm registry are build arguments, because Docker Hub and other registries may be unreachable from Iran. The runbook also covers building elsewhere and moving images with `docker save` and `docker load`.

---

## 5. Core designs

These rules apply to every phase.

### 5.1 Tenant isolation

- Every company-owned table has a `company_id`.
- Row-level security is **enabled and forced** on all of these tables.
- Foreign keys between them include `company_id`, so a row cannot point to another company's data.
- Each request runs in a transaction that sets the current company with a transaction-local setting. If the setting is missing, queries return no rows.
- Database roles:
  - `kikey_owner`: owns the schema and runs migrations only.
  - `kikey_app`: used by the API and worker, and cannot bypass row-level security.
  - `kikey_platform`: used by platform admin endpoints. It can read company, plan and usage data, but not punches, leave or payslips.
- Lookups that happen before the company is known (sign-in, kiosk pairing, job scheduling) go through a few narrow, reviewed `SECURITY DEFINER` functions with a fixed `search_path`.
- A static check, which runs without PostgreSQL, fails if a migration creates a table with `company_id` but no forced policy. An integration test verifies the same thing in the real database.

### 5.2 Rotating QR

**Pairing.** An admin creates a kiosk and gets a short single-use pairing code. The tablet exchanges it for a random 32-byte secret, which it stores as a non-extractable WebCrypto key. The server stores the secret encrypted.

**Code.** The time step is `floor(unix_seconds / 15)`. The tablet displays:

```
https://app.<domain>/p#1.<kioskId>.<step>.<mac>
mac = first 16 bytes of HMAC-SHA256(secret, "kikey-qr-v1|" + kioskId + "|" + step), base64url
```

The data sits after `#`, so it does not reach server logs. If someone scans it with the normal camera app, the page explains how to use the PWA.

**Verification.** The server recalculates the MAC. The punch time comes from the **code's step**, not the phone's clock.

| Case | Result |
|---|---|
| Valid code, received within 45 seconds | Accepted, marked `live` |
| Valid code, received later, within the company's limit (default 72 hours) | Marked `late_sync`. Company policy decides between automatic acceptance and manager review. Default: review. |
| Code older than the limit, or from the future | Rejected with a clear message |
| Invalid MAC, or revoked kiosk | Rejected and logged |
| Same punch ID sent again | Returns the original result |
| Same employee and direction within 2 minutes | Treated as a duplicate |

**Kiosk clock.** The kiosk synchronizes with the server and keeps time with a monotonic clock between syncs. If the clock jumps, or the last sync is older than 24 hours, it shows a warning and reports it once it is online. If it restarts offline and cannot trust its clock, it does not show a code.

**Known limit.** A colleague can send a live photo of the code to someone outside. Short-lived codes, one phone per employee and `late_sync` flags make this harder, but do not prevent it. Do not claim otherwise in sales material. An optional kiosk photo is planned as a growth phase.

### 5.3 Phone binding

- On activation, the PWA creates a non-extractable signing key and registers its public key.
- Each punch is signed with that key. One phone is active per employee.
- Only people who punch bind a phone. The management app needs a normal sign-in, and can be open on a phone and a computer at the same time.
- Changing phones requires approval by a manager or HR. It is recorded in the audit log.
- On iPhone, Safari and the installed PWA do not share storage, so the PWA guides the user to **install first, then activate**.
- Clearing browser data removes the key. The recovery path is the same as changing phones.

### 5.4 Punches and calculated days

- `punches` is append-only. The database role has no update or delete permission on it.
- A correction is a separate approved record that adds a punch or excludes one, with a reason, a requester and an approver.
- Daily results are **derived**. They can be deleted and recalculated from punches, corrections, leave and rules at any time.
- Work rules have effective dates. Changing a rule today does not alter last month.
- A locked month is a stored snapshot and is never recalculated silently.
- People who do not punch have no daily results, so nothing marks them as absent (section 5.10).

### 5.5 Time and calendar

- Store timestamps in UTC and durations as whole minutes.
- Convert with the IANA zone `Asia/Tehran`. Never hard-code an offset.
- Store calendar dates as ISO dates and show them in Jalali. Months for reports, leave and timesheets are **Jalali months**.
- Official holidays are data that the platform maintains. Dates based on the lunar calendar can change by announcement. Companies can add or override days.
- The UI is right-to-left with Persian digits. Inputs accept Persian, Arabic and Latin digits. Normalize ي/ی and ك/ک before saving or searching.

### 5.6 Work rules

| Setting | Options |
|---|---|
| Schedule type | Fixed, flexible, or total hours only |
| Start window | Earliest and latest start |
| Required minutes | Per weekday |
| Unpaid break | None, fixed, or only above a number of hours |
| Early arrival | Counted or not |
| Lateness tolerance | Minutes |
| Extra time | Automatic, needs approval, or not counted, with an optional monthly cap |
| Balance mode | Each day separately, offset within the month, or carried forward with a cap |
| Shortfall settlement | Ordered steps applied at month end: use leave, report to payroll, or carry forward (section 5.8) |
| Day boundary | The hour at which a new attendance day begins |

A rule is assigned to the company, a department or an employee. The most specific one wins.

**Pilot preset** (confirmed by the pilot company):

- Flexible, start 08:00 to 10:00, Saturday to Wednesday. Thursday and Friday are days off.
- 510 required minutes per day. Lunch is part of working time, so there is no break deduction.
- Time before 08:00 is not counted, because the office is closed.
- Extra time is automatic, up to 25 hours (1,500 minutes) per person per Jalali month, and offsets shortfall within the month.
- Remaining shortfall is taken from leave first, then reported to payroll as a deduction.
- Remaining extra time is reported to payroll as overtime and is not carried forward.
- Leave is granted per season: 7.5 days, available in full from the first day of the season.
- Unused leave carries forward to the next season, without a cap.
- Thursdays, Fridays and holidays inside a leave period are not deducted from leave.
- An employee who joins mid-season gets leave in proportion to the days employed.

Expected results for the pilot preset. These are mandatory unit tests:

| Punches | Counted | Balance | Notes |
|---|---|---|---|
| 08:00–16:30 | 510 | 0 | |
| 10:00–18:30 | 510 | 0 | Latest start, not late |
| 09:10–17:40 | 510 | 0 | |
| 07:40–16:30 | 510 | 0 | Counting starts at 08:00 |
| 08:30–16:00 | 450 | −60 | |
| 08:00–18:00 | 600 | +90 | |
| 10:20–18:50 | 510 | 0 | 20 minutes late |
| 08:00–12:00, 13:00–17:30 | 510 | 0 | Gap is not counted |
| 08:00–12:00, 14:00–16:30, with 120 minutes of approved leave | 390 + 120 leave | 0 | |
| 08:00, no exit | None | None | Incomplete, needs a correction |

Lateness is reported on its own and is **never deducted a second time** from the balance. In a month with one +90 day and one −60 day, the net balance is +30.

### 5.7 Security baseline

- Sessions use secure, HTTP-only, same-site cookies, with CSRF protection on state-changing requests.
- One-time codes are hashed, expire quickly and are rate-limited by phone number and IP address.
- Every endpoint declares its permission. A test fails if one does not.
- Payslip files and kiosk secrets are encrypted at the application level.
- Logs never contain one-time codes, national IDs, payslip content or full phone numbers.
- Fonts, scripts and icons are self-hosted. No CDN and no foreign analytics.

### 5.8 Leave periods and month-end settlement

**Leave periods.** Each leave type that uses a balance has these settings:

| Setting | Options |
|---|---|
| Grant period | Jalali month, season or year |
| Amount per period | Days, with fractions allowed |
| Availability | In full at the start of the period, or accrued gradually |
| Unused leave at period end | Expires, or carries forward with an optional cap |
| Joining or leaving mid-period | Proportional to days employed, or the full amount |
| Days off and holidays inside a leave period | Counted or not |

The balance is stored in minutes. One leave day equals the required minutes of a normal working day in the employee's rule. For the pilot, 7.5 days × 510 = 3,825 minutes per season, and all of it can be used in the first month. Seasons are Farvardin–Khordad, Tir–Shahrivar, Mehr–Azar and Dey–Esfand.

**Settlement.** At month end, a shortfall goes through the company's ordered steps. For the pilot:

1. Offset it with the month's extra time, after applying the monthly cap.
2. Take the rest from the leave balance.
3. Report what is left as unpaid shortfall minutes in the payroll export. Kikey does not calculate the amount of money.

Mandatory unit tests, in minutes, with the pilot's cap of 1,500:

| Shortfall | Extra time worked | Leave available | From leave | Unpaid shortfall | Overtime to payroll | Above the cap |
|---|---|---|---|---|---|---|
| 300 | 300 | 1,000 | 0 | 0 | 0 | 0 |
| 300 | 120 | 1,000 | 180 | 0 | 0 | 0 |
| 300 | 120 | 100 | 100 | 80 | 0 | 0 |
| 300 | 0 | 0 | 0 | 300 | 0 | 0 |
| 60 | 90 | 1,000 | 0 | 0 | 30 | 0 |
| 0 | 1,500 | 1,000 | 0 | 0 | 1,500 | 0 |
| 0 | 1,800 | 1,000 | 0 | 0 | 1,500 | 300 |
| 300 | 1,800 | 1,000 | 0 | 0 | 1,200 | 300 |

Rules:

- Lists and tables show shortfall and extra time **after** they offset each other, and say so next to the numbers. A shortfall then always equals "from leave" plus "unpaid". The full amounts are one tap away, in the details of the person.
- People who do not punch have no shortfall, extra time or settlement. Their leave is taken from the balance as usual.
- Extra time above the cap is not counted, but it is never hidden. The employee, manager and HR see it as a separate number, and the employee and manager are warned when 80% of the cap is used.
- "Leave available" excludes leave that is already approved for later dates, so settlement never consumes someone's booked holiday.
- A month is settled against the season it belongs to, even if it is closed later. Khordad uses the spring balance, before any unused leave expires or carries forward.
- Months are locked in order.
- Settlement is a preview until the month is locked. The employee sees it on the timesheet before confirming. Locking writes it to the leave ledger, and reopening reverses it with a new ledger entry.

### 5.9 Design direction

The interface should look modern and polished, stay calm, and be recognizable as Kikey. Appearance is a selling point, because the main competitor is considered ugly.

The owner approved the direction in Phase 0. [docs/design/README.md](docs/design/README.md) records it, and [docs/design/directions.html](docs/design/directions.html) shows the screens.

**The idea: time is the interface.** The signature element is the **ring**, a circle that fills up as a person works towards the required hours of the day. It is large on the employee's home screen and small in front of a name in a list. The **weekly bars** go with it: one bar per day, starting at zero, with a dashed line for the required time. Once someone can read them in one place, they can read them everywhere. Every value comes from the employee's work rule and is never hard-coded.

**One design language for all apps.** The apps differ in layout, not in style:

- Employee app: phone only, with the main action fixed at the bottom.
- Management app: bottom tabs on a phone, a side menu on a desktop. The width decides the layout, and the role decides the sections. For middle managers the phone comes first, for HR and finance the desktop. For the CEO both are complete.
- On a phone, a person's details open as a bottom sheet. On a desktop they open in a side panel, and the list stays visible.
- The platform panel is designed in Phase 14.

**Calm by default**

- One main action per screen. Secondary actions are quieter, and rare ones go in a menu.
- Show the exception, not the routine. People who are on time look neutral. Only lateness, absence and items that need a decision get color.
- Use space, alignment and type size to create structure before adding borders, boxes or shadows.
- Show the summary first and the details on tap.
- Lists of people are compact rows, not a grid of cards.

**Character**

- Large, confident numerals for times and balances. Digits have a fixed width in tables, lists and running clocks, so that columns line up, and a natural width in the large time inside the ring and in sentences.
- One accent color, amber, on a dark blue base, plus a small set of status colors. Green only means "present". Orange for lateness is clearly different from the amber accent. Status is never shown by color alone.
- The typeface is Vazirmatn, under a license that allows web embedding.
- One consistent icon set, used only where an icon helps.
- Short, purposeful motion, such as the ring filling after a punch. Respect the reduced-motion setting.
- Friendly, plain Persian text, such as "ورودت ثبت شد، ۸:۴۲" instead of "عملیات با موفقیت انجام شد".

**Avoid the generic generated look**

- Purple or blue gradients, glass effects, glowing blobs and gradient text
- A dashboard that opens with four identical statistic cards, each with an icon in a tinted square
- Cards inside cards, everything heavily rounded, and a shadow on every element
- Emoji as icons, decorative badges, and filler text under every heading
- An unmodified component library theme

**Requirements**

- Text contrast of at least 4.5:1, visible keyboard focus, and touch targets of at least 44 pixels.
- Employee screens, and the manager's daily screens, work with one hand at 360 pixels wide. The management app works from phone to desktop.
- Version 1 has a dark theme. The finance sections, "کارکرد ماه" and "فیش‌های حقوقی", have a light work area on a desktop, because people read numbers there for hours. The side menu stays dark. Colors are semantic tokens, so a full light theme can be added later.
- Printed reports are black on white.
- A disabled action says why on the screen, for example "برای تأیید یا رد، اینترنت لازم است."
- The kiosk is readable from two meters, and its QR code always has a plain light background.

**Review.** Each phase with UI ends with a look at the real screens on phones (360×640 and 390×844) and desktops (1280 and 1440 pixels wide), plus one look at 768 pixels, where the management app changes its layout. Use long Persian names, 55 people of whom 50 punch, and empty, error and offline states. Counts on a screen must add up. Compare them with this section and fix what looks generic or crowded. If no browser is available on the development machine, add this review to the owner's checks and say so.

### 5.10 Who sees what, and people who do not punch

**One management app, many roles.** The role decides which sections appear. This is only for clarity: permissions stay enforced by the API, not only by hiding sections. A middle manager gets data about their own team only, whatever address they open.

**Punching is a setting per person.** It is not a result of the role. A manager in one company may punch, and an employee in another may not. The default for a new person is that they punch. The setting has effective dates, like work rules, so changing it does not alter earlier months.

People who do not punch:

- are never shown as late or absent, and are left out of attendance counts, shortfall, extra time and timesheets. Lists show them as "بدون ثبت ورود".
- do not bind a phone and do not need the employee app.
- still have a work rule, because it defines their working days and the length of a leave day.
- still have leave and payslips.

**Personal section.** Managers and the CEO do not use the employee app. "بیشتر" in the management app therefore has a personal section with their own leave requests, leave balance and payslips. The phone and the desktop both have it. Someone with a management role who also punches uses the employee app for punches and timesheets.

**Requests**

- A request goes to the manager of the person's department. A manager's own request goes to the CEO, and the CEO's own request to HR (open decision 8). Nobody approves their own request, with the one exception in section 6.
- By default the CEO sees requests from managers, plus any request that has waited more than one working day. The filter "همه" shows the rest. A request has waited more than one working day when a full working day of the company has passed after the day it was sent. The person's department and the waiting time are shown.
- When two people can decide, the first decision counts. The other person sees who decided.
- Approving takes one tap, with "برگرداندن" for a few seconds. The API stores the decision at once, but applies it and notifies the employee only after that time. Rejecting asks for a short reason, which the employee can read.
- Approving and rejecting are off while the device is offline, and the screen says why. A stored decision could contradict one that someone else made in the meantime.

**Before the start window ends**, a person who has not arrived is "هنوز نیامده", not absent. Absence begins after the latest start in the person's work rule.

---

## 6. Data model

| Group | Tables |
|---|---|
| Global | `users`, `sessions`, `otp_codes`, `plans`, `official_holidays`, `platform_admins`, `platform_audit_log` |
| Company | `companies`, `subscriptions`, `invoices` |
| People | `memberships` (user, company, role), `employees`, `employee_punching` (whether the person must punch, with effective dates), `departments` (with a manager), `invitations`, `employee_devices` |
| Attendance | `kiosks`, `punches`, `punch_corrections`, `attendance_days` |
| Rules | `work_rules`, `work_rule_assignments`, `company_holidays` |
| Leave | `leave_types`, `leave_entries` (balance ledger), `leave_requests` |
| Month end | `timesheets`, `timesheet_confirmations`, `payslip_batches`, `payslips` |
| Other | `notifications`, `notification_preferences`, `push_subscriptions`, `files`, `audit_log` |

Apart from the Global group, every table is company-owned and follows section 5.1. In `companies`, the row's own `id` acts as the company key. Each table is created in the phase that first needs it.

One user can belong to several companies, for example an accountant who serves two customers.

### Roles

In the pilot, "Manager" is a middle manager and "Owner" is the CEO.

| Capability | Employee | Manager | HR | Finance | Owner |
|---|---|---|---|---|---|
| Own attendance, leave and payslips | ✓ | ✓ | ✓ | ✓ | ✓ |
| View team attendance and approve requests | | Own team | All | | All |
| Employees, rules, holidays, kiosks | | | ✓ | | ✓ |
| Close and reopen months | | | ✓ | | ✓ |
| Reports and exports | | Own team | ✓ | ✓ | ✓ |
| Upload and publish payslips | | | | ✓ | ✓ |
| Roles, subscription and company settings | | | | | ✓ |

One person can hold several roles. Whether someone punches is a separate setting and not part of the role (section 5.10). Nobody can approve their own request, unless they are the company's only approver. That exception is recorded in the audit log.

---

## 7. Phases

Each phase lists **Checks here** (run on the development machine) and **Owner checks** (run on the owner's machine).

### Phase 0: Repository foundation

**Goal:** an empty but complete workspace where every later phase has a place, and a visual direction that the owner has chosen.

**Build**
1. Initialize Git. Add `.gitignore`, `.gitattributes` and `.editorconfig`.
2. Create the npm workspaces, strict TypeScript, ESLint, Prettier and Vitest.
3. Create minimal versions of `api` (health endpoint), `employee`, `admin` and `kiosk`.
4. Add `npm run check`: format, lint, types, unit tests and builds.
5. Write `CLAUDE.md` with the conventions from sections 3 and 5.
6. Create design directions that follow section 5.9 in one self-contained file: `docs/design/directions.html`, with realistic Persian data. The final version shows employee home, the management app for each role, and the kiosk.
7. **Stop and ask the owner to choose.** Combining parts of several directions is fine. Record the choice in `docs/design/README.md`.
8. In `packages/ui`, build the chosen direction: design tokens, self-hosted font, RTL setup, Persian number formatting, the ring and the weekly bars, and basic components: button, input, list row, table, dialog, toast, empty state.
9. Add the brand config file.

**Checks here:** `npm run check` passes from a clean `npm ci`. All three front ends render right-to-left Persian text. Unit tests cover number formatting, the calculations of the ring and the weekly bars, and the contrast of the colors.

**Owner checks:** open `docs/design/directions.html` in a browser, on the Mac and on a phone. Docker is not needed.

---

### Phase 1: Docker Compose, database and tenant isolation

**Goal:** the stack starts with one command, and one company cannot read another's data.

**Build**
1. Multi-stage Dockerfiles that run as a non-root user, with registry and base images as build arguments.
2. `compose.yaml`, `compose.dev.yaml` and `compose.test.yaml`, with health checks and start order.
3. Migration runner, database roles and the first migrations: companies, users, memberships, audit log.
4. Tenant transaction helper in the API. Code cannot get a company-scoped connection without a company.
5. Static migration check from section 5.1, added to `npm run check`.
6. Integration tests for isolation: read, insert, update and delete across companies, a missing company setting, and forced policies on every company table.
7. `.env.example` with a comment for each variable.

**Checks here:** `npm run check`, unit tests for the helper with a fake driver, and the static check tested against deliberately bad migrations.

**Owner checks**
- `docker compose -f compose.yaml -f compose.dev.yaml up --build` ends with all services healthy.
- `docker compose -f compose.yaml -f compose.test.yaml run --rm test` passes.
- Data survives `docker compose down` followed by `up`.
- The images also build for `linux/amd64` on the Mac. The verify document gives the command.

---

### Phase 2: Sign-in, roles and audit log

**Goal:** people can sign in safely, and every endpoint knows who is asking.

**Build**
1. Sign-in with phone number and one-time code, including rate limits and expiry.
2. SMS provider interface with a console implementation for development. The real provider comes in Phase 10.
3. Single-use activation codes that HR can hand to an employee, so SMS is never the only way in. The code opens the app that fits the person: the employee app, or the management app for people who do not punch.
4. Sessions: rotation, sign-out, sign-out everywhere, and company selection for users with several companies.
5. Permission guard based on the role table, including "own team only" for managers, and a test that every endpoint declares a permission. The app hides sections that a role cannot use, but the guard decides.
6. Audit log service that records actor, action, target, before, after and time.
7. Command-line tool to create a company and its first owner. The owner also gets an employee record, for leave and payslips.
8. Sign-in screens for the management app and the employee app.

**Checks here:** unit tests for code expiry, rate limits, permissions and session rules. Component tests for sign-in.

**Owner checks:** create a company with the command-line tool, sign in with the code from the log, and run the integration tests.

---

### Phase 3: Company setup and employees

**Goal:** a company can add its 55 people in minutes.

**Build**
1. Management app layout: bottom tabs on a phone, a side menu on a desktop, sections by role, company switcher, tables that become lists on a phone, and loading, empty and error states. The app is an installable PWA with its own name and icon. Dialogs on a phone also close with the back gesture and by swiping down.
2. Departments with a manager for each. A department without a manager sends its requests to the owner.
3. Employees: create, edit, deactivate, search and filter. National ID is optional and validated when present. Deactivating keeps history. "Must punch" is a setting per person with an effective date (section 5.10).
4. Excel import, with a column for "must punch": downloadable template, preview with errors per row, then confirm. Nothing is saved if any row is invalid. Importing the same file again does not create duplicates.
5. Invitations by SMS link, or by a printable or on-screen activation code.
6. Role management for the owner. The last owner cannot be removed.

**Checks here:** unit tests for import parsing (Persian digits, missing leading zeros, duplicate phones, wrong headers, the punching column), national ID validation, role rules and effective dates of the punching setting. Component tests for the sections that each role sees, on a phone and on a desktop.

**Owner checks:** import the 55-row sample file, in which 5 managers do not punch, repeat the import, and run the integration tests, including manager visibility limits. Install the management app on a phone next to the employee app, and confirm that the icons are easy to tell apart.

---

### Phase 4: Kiosk and rotating QR

**Goal:** a cheap tablet at the door shows valid codes, even without internet.

**Build**
1. `packages/core`: create and verify codes as in section 5.2, with fixed test vectors shared by server and browser.
2. Kiosk management in the management app: create, pair, rename, revoke, last seen, clock status.
3. Kiosk page: pairing, large QR, clock, Jalali date, company name, countdown and connection status.
4. Offline operation: service worker, clock synchronization, clock-jump detection and automatic recovery after a restart.
5. Screen wake lock, full screen, and protection against leaving the page by accident.
6. Setup guide for the tablet, in Persian.

**Checks here:** unit tests for test vectors, step boundaries, altered codes, clock jumps and an untrusted clock after restart. Same results in Node and browser crypto.

**Owner checks:** pair a real tablet, disconnect the internet for 10 minutes and confirm that codes keep changing, restart it while offline, then revoke it.

---

### Phase 5: Employee PWA and punching

**Goal:** an employee punches in a few seconds, on Android or iPhone, online or offline.

**Build**
1. Installable PWA with separate installation guidance for Android and iPhone, followed by activation.
2. Phone binding and change-phone requests as in section 5.3.
3. QR scanning with a bundled decoder, because the browser's built-in one is not available on every phone. Clear help when camera permission is denied.
4. Punch endpoint with all the cases in section 5.2, signature check and duplicate protection.
5. Offline queue: save, show as "waiting to send", and retry when the app opens or reconnects. iPhone does not support reliable background sync, so do not depend on it.
6. Home screen: the ring with today's time, current state, one large button that suggests entry or exit, today's punches and the weekly bars. Until Phase 7 the required time comes from a development setting, and never from a constant in the screen.
7. "درخواست‌ها" in the management app, phone first, with the rules of section 5.10. Its first contents are phone changes and `late_sync` punches.

**Checks here:** unit tests for every row of the verification table, the queue, retries and duplicates, and a refused punch from a person who does not punch. Component tests for camera errors, approving, undo, rejecting with a reason, and disabled actions while offline.

**Owner checks**
- Integration tests pass.
- Phones need HTTPS for the camera. The verify document explains how to do this on a local network, using Caddy's internal certificate or a test domain. It covers finding the Mac's local address, the macOS firewall prompt, trusting the certificate on Android and iPhone, and using Safari's Web Inspector on the Mac to read errors from a connected iPhone.
- Test at least two Android phones and one iPhone: install, activate, punch online, punch in airplane mode, then reconnect.

**Milestone A:** put the tablet at the pilot company's door for a day with a few volunteers and test data. Measure the time per punch and the failure rate. The target is under 5 seconds from opening the app. Decide whether QR is good enough before continuing.

---

### Phase 6: Calendar and daily time engine

**Goal:** a trustworthy calculator with no database, network or UI.

**Build** (all in `packages/core`)
1. Jalali conversion, month boundaries, leap years and weekdays.
2. Attendance day boundary, including work past midnight.
3. Pairing punches into intervals and detecting incomplete or inconsistent days.
4. Daily calculation for fixed, flexible and total-hours rules, breaks, early arrival, lateness, holidays and leave.
5. Balance for the three balance modes.
6. An explanation with each result, such as "counting started at 08:00 because early arrival is not counted". The UI shows it to employees and managers.

**Checks here**
- Every row of the table in section 5.6.
- Property tests: input order does not matter, counted time never exceeds presence, results are repeatable.
- Nowruz, leap-year Esfand, and months of 29, 30 and 31 days.

**Owner checks:** none.

---

### Phase 7: Work rules and holidays

**Goal:** HR can describe their company's rules without our help.

**Build**
1. Storage for rules with effective dates, and assignment to company, department or employee.
2. Rule editor with ready-made presets: fixed office hours, flexible hours (the pilot preset) and total hours only.
3. **Try it** panel: enter sample punches and see the result and its explanation before saving.
4. Official holiday calendar, with an import tool and company overrides.
5. Setup checklist for new companies: departments, employees and who punches, rules, holidays, kiosk, first punch.

**Checks here:** unit tests for effective dates, assignment priority and overlaps. Component tests for the editor and the try-it panel.

**Owner checks:** integration tests. Create the pilot preset and confirm the table in section 5.6 through the try-it panel.

**Needed from the owner:** the current year's official holiday list, checked against the published calendar.

---

### Phase 8: Attendance days, dashboard and corrections

**Goal:** punches become reliable daily results that people can see and fix.

**Build**
1. Worker job that calculates days after a punch, correction, or rule or holiday change, plus a nightly job for absences. People who do not punch are skipped. Repeating a job gives the same result.
2. "امروز" in the management app, refreshed by polling. It counts only people who punch: present, late, absent, on leave, incomplete, and not yet arrived.
   - Middle manager, phone: "۸ نفر از ۱۰ نفر حاضرند", up to three requests, then late and absent people. When nothing needs attention, a calm empty screen says so.
   - CEO, desktop: departments with attendance and with this month's shortfall and extra time, then decisions, then late and absent people. Selecting a person opens a side panel.
   - CEO, phone: the same tabs as a manager, for the whole company, with a department filter.
   - Offline: the last known data with its time, and disabled decisions.
3. "کارکنان": a searchable list with filters whose numbers match their rows, and details of a person: today's entry and exit, weekly bars and monthly balance.
4. The CEO's default list of requests and the filter "همه" (section 5.10).
5. Employee calendar: monthly view with a small ring per day, daily details, explanation and running balance.
6. Correction requests for forgotten or wrong punches, with a reason, approval or rejection.
7. Manual entry by HR, always marked as manual with a reason.
8. Extra-time approval, for companies whose rule requires it.

**Checks here:** unit tests for the recalculation scope, absence rules, people who do not punch, department totals that add up to the company, approval permissions, and "more than one working day" across weekends and holidays. Component tests for the dashboard of each role and the calendar.

**Owner checks:** integration tests, including two simultaneous punches, two managers who decide on the same request, a manager who asks for another team's data, and a repeated job. Stop the worker, punch, start it again, and confirm that the day is calculated.

---

### Phase 9: Leave and missions

**Goal:** leave requests move from paper to the phone and count correctly.

**Build**
1. Leave types: annual, sick, unpaid, mission, remote work, and custom types. Each type defines whether it uses the balance, counts as work and needs a file.
2. Balance as a ledger in minutes, with the period settings in section 5.8. Entry types: opening balance, grant, use, settlement, adjustment, carry-forward and expiry. Employees see the balance and the end date of the current period.
3. Daily and hourly requests that exclude holidays and days off and reject overlaps.
4. Approval by the manager, with an optional second step by HR. A manager's own request goes to the CEO. Cancellation after approval also needs approval.
5. Personal section in the management app: own leave requests, their status, and the leave balance with the end date of the period. Managers and the CEO use it instead of the employee app (section 5.10).
6. Team leave calendar, shown during approval so that conflicts are visible.
7. Encrypted file attachments, with type and size checks.
8. Import of opening balances from Excel, including people who do not punch.

**Checks here:** unit tests for the ledger, monthly, seasonal and yearly grants, using a full season's leave in its first month, joining mid-season, requests that span two seasons, holidays inside a leave period, overlaps, hourly leave with the time engine, year change, leave of people who do not punch, and the approver of a manager's and of the CEO's own request.

**Owner checks:** integration tests, including two simultaneous requests that together exceed the balance. Request leave as a manager in the management app, and approve it as the CEO. Upload and download an attachment after a container restart.

**Needed from the owner:** default leave limits reviewed by a labour-law adviser before they are shipped as a preset.

---

### Phase 10: Notifications

**Goal:** managers hear about what matters and are not flooded.

**Build**
1. In-app inbox in both apps as the reliable base channel. All other channels are extra.
2. Preferences per manager: every arrival, only lateness and absence, or a daily summary (default). Quiet hours included. A middle manager hears only about their own team. The CEO can choose the whole company or some departments.
3. Events: arrival, lateness, absence, forgotten exit, requests and decisions, phone change, kiosk offline. People who do not punch never cause an attendance event. The CEO hears about a request of a manager at once, and about other requests only when they have waited more than one working day.
4. SMS through a domestic provider, for one-time codes and selected events, with a monthly limit per company.
5. Web Push as best effort. The employee app and the management app are different addresses, so each one asks for its own permission. A notification opens the item it is about. Web Push depends on services from Google and Apple that may be unreachable.
6. Optional channel for a domestic messenger bot, such as Bale, behind the same interface. Check its current documentation first.
7. Delivery through a queue with retries, no duplicates, and a delivery log.

**Checks here:** unit tests for preferences, grouping, quiet hours, limits and retries, using fake providers.

**Owner checks:** integration tests, one real SMS, and push from both apps on Android and on an iPhone with the apps installed. Block the providers and confirm that punching still works.

**Needed from the owner:** an SMS provider account and approved message templates.

**Milestone B:** the product can replace the fingerprint device.

---

### Phase 11: Monthly timesheet and confirmation

**Goal:** month end without printing a sheet for each person.

**Build**
1. Timesheet states: open → sent → confirmed or disputed → locked. Everyone whose setting says that they must punch gets a timesheet, even without a single punch. If the setting changes during the month, the timesheet covers only the days on which it applied.
2. Pre-close check that lists incomplete days and pending requests.
3. Settlement as in section 5.8: a pure function in `packages/core`, a preview for HR, and ledger entries when the month is locked.
4. Employee review: daily details, totals and settlement (offset by extra time, taken from leave, sent to payroll), then confirm or dispute a specific day with a comment.
5. Confirmation record: who, when, the content's hash and the signature of the bound phone.
6. Locking stores a snapshot. Reopening needs a reason, reverses the settlement, creates a new version and needs a new confirmation.
7. Reminders for people who have not responded. HR can close without a response, and the timesheet shows this clearly.
8. "کارکرد ماه" in the management app: time worked, shortfall, overtime, taken from leave, unpaid shortfall and confirmation status, with search, filters, sorting, and a header and totals that stay visible. On a desktop the work area is light. A note above the table says that shortfall and overtime are shown after offsetting, and the side panel shows the full settlement. On a phone it is a list. A middle manager sees only their own team.
9. Excel export for payroll with configurable columns, including unpaid shortfall and remaining extra time, and a print-ready consolidated report that browsers can save as PDF.

**Checks here:** every row of the settlement table in section 5.8, plus unit tests for season boundaries, reversal, all state changes, hash stability, snapshots, export values, and a person whose punching setting changes during the month.

**Owner checks:** integration tests, including a leave request approved while the month is being locked. Close a month for the sample company, confirm that it has 50 timesheets for its 55 employees, dispute one, reopen it, confirm that leave balances return to their earlier values, and compare the Excel totals with the screen.

**Needed from the owner:** a labour-law adviser's view on whether electronic confirmation is accepted as evidence. Until then, keep the consolidated signed report available.

---

### Phase 12: Payslips

**Goal:** everyone opens their own payslip on the phone.

**Build**
1. Upload from Excel with saved column mapping, or as a ZIP of PDF files named by personnel number.
2. Matching preview: matched, unmatched, duplicate, missing. Payslips are for all employees, including those who do not punch, so nobody is left out of "missing". Nothing is visible to employees before **Publish**.
3. Encrypted storage, access limited to the employee and finance, and each access recorded.
4. List and detail view of a person's own payslips in the employee app, with download, print and an optional "received" confirmation.
5. The same view in the personal section of the management app, for managers and the CEO (section 5.10).
6. Replace or withdraw a published payslip while keeping its history.
7. Safe file handling: limits on size, file count and extracted size, and protection against unsafe paths in ZIP files.

**Checks here:** unit tests for mapping, matching, amounts in rial and toman, malicious ZIP files and permissions.

**Owner checks:** integration tests. Publish sample payslips for all 56 people, the CEO included. Confirm that one employee cannot open another's, even with a direct link, and that a manager opens their own in the management app but no one else's. Confirm that stored files are unreadable without the key.

**Needed from the owner:** an anonymized sample export from the pilot's payroll software.

**Milestone C:** no paper is needed for timesheets or payslips.

---

### Phase 13: Production hardening and pilot launch

**Goal:** safe to hold real people's data.

**Build**
1. `compose.prod.yaml`: resource limits, restart policies, log rotation, and only ports 80 and 443 public.
2. TLS with automatic certificates, plus a documented manual option in case the certificate authority is unreachable.
3. Nightly encrypted backups of the database and files, a copy to separate domestic storage, retention rules and a **tested restore script**.
4. Security review: headers, content security policy, rate limits, dependency audit, permission review.
5. Monitoring: health page, structured logs, and alerts for a failed backup, full disk, stuck jobs and an offline kiosk.
6. End-to-end tests for the main path: invite, activate, punch, correct, leave, close the month, view a payslip. A second path covers a manager who does not punch: sign in to the management app, approve, request leave, view a payslip.
7. Load test for the morning rush: 2,000 punches in 5 minutes across companies.
8. Runbooks: install, update, roll back, restore, rotate keys, build `linux/amd64` images on a Mac, move images without registry access.
9. Short Persian guides for employees, managers, HR and finance, and the CEO, and a privacy notice.

**Checks here:** `npm run check`, dependency audit, and configuration tests that need no Docker.

**Owner checks:** deploy to a clean server using only the runbook, restore a backup on another machine, update and roll back, then run the end-to-end and load tests.

**Milestone D: pilot launch.** Run alongside the fingerprint device for two months.

| Measure | Target |
|---|---|
| People who punch, activated in the first week | 90% |
| Punches that succeed on the first try | 98% |
| Unexplained differences from the fingerprint device | 0 at month end |
| Employees who confirm the timesheet in the app | 90% |
| Printed timesheets and payslips in month two | 0 |

---

### Phase 14: Platform panel and subscriptions

**Goal:** serve many customers without touching the database.

**Build**
1. The platform panel as a separate desktop app, `apps/platform` on `platform.<domain>`. Show its design to the owner before building it.
2. Platform sign-in with a second factor, kept separate from company accounts.
3. Company list with status, employee count, last activity and kiosk health. No access to attendance or payslips.
4. Plans with a price per employee, a monthly minimum, limits and a trial period. Money is stored as whole rials.
5. Invoices and manual activation after a bank transfer.
6. Expiry: reminders, then a grace period, then read-only for admins. **Punches are still recorded, and data can still be exported.**
7. Self-service registration for a trial company, using the Phase 7 checklist.
8. Support access only after the customer approves it, limited in time and recorded in the audit log.
9. Full data export, and deletion after a waiting period.

**Checks here:** unit tests for pricing, limits, expiry states and changes during a period.

**Owner checks:** integration tests, including that the platform role cannot read punches or payslips. Register a company from zero to its first punch without help.

**Milestone E:** ready for a second customer.

---

## 8. Test strategy

| Level | Covers | Runs |
|---|---|---|
| Unit | Time engine, QR, leave, permissions, imports, states | Development machine, every session |
| Component | Forms, right-to-left layout, error states | Development machine, every session |
| Static | Types, lint, migration isolation check | Development machine, every session |
| Integration | Row-level security, transactions, jobs, API with PostgreSQL | Owner, in containers |
| End-to-end | Main user paths in Chromium and WebKit | Owner, in containers, from Phase 13 |
| Real devices | Camera, installation, offline, push | Owner, Phases 4, 5, 10 and 13 |

Containerized WebKit is not a real iPhone and does not replace testing on one.

**Definition of done for every phase**

- [ ] The goal works through the UI, not only through the API.
- [ ] `npm run check` passes.
- [ ] Every new company table has a forced policy and an isolation test.
- [ ] Every new endpoint has a permission and a test for refused access.
- [ ] Sensitive actions are written to the audit log.
- [ ] Text is in Persian, and loading, empty and error states exist.
- [ ] Screens follow the chosen design direction and passed the review in section 5.9.
- [ ] The verify document is written, and unverified items are reported as unverified.

---

## 9. Growth phases

Choose the order from customer demand after the pilot. Each one is about one session, unless noted.

| Phase | Content | Build it when |
|---|---|---|
| 15 | Rotating and overnight shifts, schedules and shift swaps | A factory, shop or clinic wants to buy |
| 16 | Online payment through an Iranian gateway | Manual activation takes too much time |
| 17 | Fingerprint device log import, and payroll export templates | Customers want to keep their device |
| 18 | Branches with their own kiosks, managers and holidays | A customer has several locations |
| 19 | Optional photo at the kiosk, with clear notice, consent and short retention | The pilot shows punching for colleagues |
| 20 | Android app with Bluetooth, plus an ESP32 beacon that broadcasts changing codes (at least two sessions) | QR proves too slow or customers ask for it |

Phase 20 reuses the code design in section 5.2, so the rest of the system does not change. iPhones continue to use QR.

---

## 10. Risks

| Risk | Response |
|---|---|
| Employees punch for each other with a photo of the code | Short code life, phone binding, `late_sync` review, optional photo in Phase 19 |
| International internet is cut | Domestic server, self-hosted assets, SMS and in-app notifications, manual TLS option |
| Office internet is cut | Kiosk works offline, phones queue punches |
| Tablet fails or is stolen | Revoke the kiosk, pair any spare phone in minutes, HR can enter punches manually |
| Employee has no working phone | Manual entry by HR, clearly marked |
| Data leaks between companies | Forced row-level security, composite foreign keys, automated tests |
| Wrong hours damage trust | Pure tested engine, explanation of each result, two months alongside the old device |
| Errors that only appear in Docker or PostgreSQL | Verify document for each phase, and failures fixed before new features |
| A competitor lowers its price | Compete on paperless month end, ease of use and support |

---

## 11. Open decisions

Work continues with the default until the owner decides.

| # | Question | Default | Needed by |
|---|---|---|---|
| 1 | Final product name and domain | Kikey | Phase 5 |
| 2 | How does code reach the owner's machine? | A private Git repository | Phase 1 |
| 3 | May tests here use PGlite, an embedded PostgreSQL that comes as an npm package and installs no server? It would catch many SQL errors early, but would not replace the owner's checks. | No | Phase 1 |
| 4 | Pilot: does the 25-hour cap apply before or after extra time offsets shortfall? With 30 extra hours and 10 hours of shortfall, "before" leaves 15 hours of overtime and "after" leaves 20. | Before | Phase 11 |
| 5 | SMS provider | None selected | Phase 10 |
| 6 | Hosting provider in Iran and backup location | None selected | Phase 13 |
| 7 | Price | Test 20,000 toman per employee per month, with a monthly minimum | Phase 14 |
| 8 | Who approves the CEO's own leave? | HR. If the company has no other approver, the CEO approves it, and the audit log records the exception. | Phase 9 |
