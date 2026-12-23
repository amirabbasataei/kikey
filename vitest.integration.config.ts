import { defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

/** Needs PostgreSQL, so these tests run only in the containers of compose.test.yaml. */
export default defineConfig({
  resolve: { conditions: ['@kikey/source', ...defaultServerConditions] },
  ssr: { resolve: { conditions: ['@kikey/source', ...defaultServerConditions] } },
  test: {
    environment: 'node',
    include: ['apps/api/src/**/*.integration.test.ts'],
  },
});
