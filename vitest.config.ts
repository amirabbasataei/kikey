import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { conditions: ['@kikey/source', ...defaultServerConditions] },
        ssr: { resolve: { conditions: ['@kikey/source', ...defaultServerConditions] } },
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'packages/{core,contracts}/src/**/*.test.ts',
            'apps/api/src/**/*.test.ts',
            'db/**/*.test.ts',
          ],
          exclude: ['**/*.integration.test.ts'],
        },
      },
      {
        resolve: { conditions: ['@kikey/source', ...defaultClientConditions] },
        test: {
          name: 'browser-like',
          environment: 'jsdom',
          // Vitest empties CSS files, but the contrast test needs to read the tokens.
          css: { include: [/tokens\.css/] },
          include: [
            'packages/ui/src/**/*.test.{ts,tsx}',
            'apps/{employee,admin,kiosk}/src/**/*.test.{ts,tsx}',
          ],
        },
      },
    ],
  },
});
