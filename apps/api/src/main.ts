import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.ts';
import { configureApp } from './configureApp.ts';

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT must be a whole number between 0 and 65535');
}

const app = await NestFactory.create(AppModule);
configureApp(app);
await app.listen(port);
