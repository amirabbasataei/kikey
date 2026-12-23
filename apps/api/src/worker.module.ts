import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.ts';
import { HealthController } from './health.controller.ts';

/** Background jobs. The first ones arrive in Phase 8, together with the job queue. */
@Module({ imports: [DatabaseModule], controllers: [HealthController] })
export class WorkerModule {}
