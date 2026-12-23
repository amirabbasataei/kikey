/**
 * The brand config file. "Kikey" is a working name: to rename the product, change this file and
 * the DNS records. No other file may contain the display name or a domain.
 */
const rootDomain = 'kikey.example'; // Placeholder until the owner decides the domain.

export const brand = {
  displayName: 'کی‌کِی',
  latinName: 'Kikey',
  domains: {
    employee: `app.${rootDomain}`,
    admin: `admin.${rootDomain}`,
    kiosk: `kiosk.${rootDomain}`,
  },
  /** The ring of a day that is three quarters full. Inline SVG that takes the text color. */
  logoSvg:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="20" opacity=".3"/><path d="M24 4a20 20 0 1 1-20 20"/></svg>',
  /** App icons. They differ in shape and ground, because one phone can hold both apps. */
  icons: {
    employee:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><rect width="76" height="76" rx="18" fill="#18233a"/><g fill="none" stroke-width="8"><circle cx="38" cy="38" r="20" stroke="#33415e"/><path d="M38 18a20 20 0 1 1-20 20" stroke="#f5b942" stroke-linecap="round"/></g></svg>',
    admin:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 76"><rect width="76" height="76" rx="18" fill="#f5b942"/><g fill="none" stroke="#231800" stroke-width="5" stroke-linecap="round"><circle cx="54" cy="22" r="5"/><circle cx="54" cy="38" r="5"/><circle cx="54" cy="54" r="5"/><path d="M40 22H18M40 38H24M40 54H18"/></g></svg>',
  },
} as const;
