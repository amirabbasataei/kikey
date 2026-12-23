import { Module } from '@nestjs/common';
import { createAppPool, Database } from './database.ts';

@Module({
  providers: [{ provide: Database, useFactory: () => new Database(createAppPool()) }],
  exports: [Database],
})
export class DatabaseModule {}
