import type { Type } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './configureApp.ts';

export async function startServer(module: Type): Promise<void> {
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a whole number between 0 and 65535');
  }

  const app = await NestFactory.create(module);
  configureApp(app);
  await app.listen(port);
}
