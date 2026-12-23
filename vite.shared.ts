import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig, type Plugin } from 'vite';
import { brand } from './packages/contracts/src/brand.ts';

/** Fills the `{{brand...}}` marks in index.html, so the name and icons exist only in the brand file. */
function brandHtml(): Plugin {
  return {
    name: 'kikey-brand-html',
    transformIndexHtml: {
      order: 'pre', // Before Vite looks for the icon as a file.
      handler: (html) =>
        html
          .replaceAll('{{brand.displayName}}', brand.displayName)
          .replaceAll('{{brand.icons.employee}}', svgUrl(brand.icons.employee))
          .replaceAll('{{brand.icons.admin}}', svgUrl(brand.icons.admin)),
    },
  };
}

function svgUrl(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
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
