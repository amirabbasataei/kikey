import type { INestApplication } from '@nestjs/common';

/** Settings that the real server and the tests must share. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
}
