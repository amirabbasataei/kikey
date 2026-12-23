import 'reflect-metadata';
import { healthResponseSchema } from '@kikey/contracts';
import { Logger, type INestApplication, type Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from './app.module.ts';
import { configureApp } from './configureApp.ts';
import { Database } from './database/database.ts';
import { WorkerModule } from './worker.module.ts';

let app: INestApplication | undefined;

afterEach(() => app?.close());

async function getHealth(module: Type, ping: () => Promise<void>): Promise<Response> {
  const testingModule = await Test.createTestingModule({ imports: [module] })
    .overrideProvider(Database)
    .useValue({ ping })
    .compile();
  app = testingModule.createNestApplication();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return fetch(`${await app.getUrl()}/api/health`);
}

describe.each([
  ['API', AppModule],
  ['worker', WorkerModule],
])('health of the %s', (_, module) => {
  it('is ok under /api when the database answers', async () => {
    const response = await getHealth(module, () => Promise.resolve());

    expect(response.status).toBe(200);
    expect(healthResponseSchema.parse(await response.json())).toEqual({ status: 'ok' });
  });

  it('is unavailable when the database does not answer', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const response = await getHealth(module, () => Promise.reject(new Error('no route to db')));

    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('no route');
  });
});
