import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';
import { brand } from './packages/contracts/src/brand.ts';

/** Fills `{{brand.displayName}}` in index.html, so the name exists only in the brand file. */
function brandHtml(): Plugin {
  return {
    name: 'kikey-brand-html',
    transformIndexHtml: (html) => html.replaceAll('{{brand.displayName}}', brand.displayName),
  };
}

/** Shared by the three front ends. */
export const frontEndConfig = defineConfig({
  plugins: [react(), tailwindcss(), brandHtml()],
  resolve: { conditions: ['@kikey/source', ...defaultClientConditions] },
  server: {
    // Each front end reaches the API through its own origin, as in production.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
