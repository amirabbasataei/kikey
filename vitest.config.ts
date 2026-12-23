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
          include: ['packages/{core,contracts}/src/**/*.test.ts', 'apps/api/src/**/*.test.ts'],
        },
      },
      {
        resolve: { conditions: ['@kikey/source', ...defaultClientConditions] },
        test: {
          name: 'browser-like',
          environment: 'jsdom',
          include: [
            'packages/ui/src/**/*.test.{ts,tsx}',
            'apps/{employee,admin,kiosk}/src/**/*.test.{ts,tsx}',
          ],
        },
      },
    ],
  },
});
