# Decisions

Newest first. Each entry says what was decided and why, so that a later session can tell whether the reason still holds.

## Phase 0

**TypeScript 6.0.3 instead of 7.** typescript-eslint 8.77 supports TypeScript below 6.1. Type-aware lint is worth more to us than the newer compiler. Move to 7 when typescript-eslint supports it.

**No accessibility lint plugin yet.** `eslint-plugin-jsx-a11y` 6.10 does not support ESLint 10. Accessibility is covered by component tests and the design review until it does.

**Workspace packages are read from source, except in the API build.** The `@kikey/source` export condition points to `src`. Type checks, tests and Vite use it, so nothing has to be built first. The compiled API runs in plain Node.js and uses `dist`.

**Relative imports include the `.ts` or `.tsx` extension.** The same import then works in Vite, Vitest, Node.js and `tsc`, which rewrites it to `.js` in the build output.

**Import path case is checked by `import-x/no-unresolved` in strict mode.** Tested with a deliberately wrong path on Windows, where the file system would have accepted it.

**The brand file is `packages/contracts/src/brand.ts`.** The API and all front ends already depend on this package. Vite fills the name into `index.html`. The domain is the reserved placeholder `kikey.example` until open decision 1 is settled.
