import 'reflect-metadata';
import { healthResponseSchema } from '@kikey/contracts';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { AppModule } from './app.module.ts';
import { configureApp } from './configureApp.ts';

let app: INestApplication;

beforeAll(async () => {
  const testingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = testingModule.createNestApplication();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
});

afterAll(() => app.close());

it('answers the health check under /api', async () => {
  const response = await fetch(`${await app.getUrl()}/api/health`);

  expect(response.status).toBe(200);
  expect(healthResponseSchema.parse(await response.json())).toEqual({ status: 'ok' });
});
