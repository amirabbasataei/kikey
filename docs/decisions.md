# Decisions

Newest first. Each entry says what was decided and why, so that a later session can tell whether the reason still holds.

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
