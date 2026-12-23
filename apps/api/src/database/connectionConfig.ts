import type { ClientConfig } from 'pg';

const passwordVariables = {
  kikey_owner: 'KIKEY_OWNER_PASSWORD',
  kikey_app: 'KIKEY_APP_PASSWORD',
  kikey_platform: 'KIKEY_PLATFORM_PASSWORD',
} as const;

export type DatabaseRole = keyof typeof passwordVariables;

/**
 * The role is chosen in code and not in the environment, so a wrong setting cannot make the API
 * connect as the owner of the tables.
 */
export function connectionConfig(
  role: DatabaseRole,
  env: NodeJS.ProcessEnv = process.env,
): ClientConfig {
  const required = (name: string): string => {
    const value = env[name];
    if (!value) throw new Error(`The environment variable ${name} is not set`);
    return value;
  };
  return {
    host: required('PGHOST'),
    database: required('PGDATABASE'),
    user: role,
    password: required(passwordVariables[role]),
    connectionTimeoutMillis: 5000,
  };
}
