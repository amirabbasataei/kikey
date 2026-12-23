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
  /** Inline SVG that takes the text color. Null until a design direction is chosen. */
  logoSvg: null as string | null,
} as const;
