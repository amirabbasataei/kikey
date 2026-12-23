import 'reflect-metadata';
import { startServer } from './startServer.ts';
import { WorkerModule } from './worker.module.ts';

// The worker listens only so that Docker can ask for its health. The port is never published.
await startServer(WorkerModule);
