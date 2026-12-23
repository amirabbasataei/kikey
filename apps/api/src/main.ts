import 'reflect-metadata';
import { AppModule } from './app.module.ts';
import { startServer } from './startServer.ts';

await startServer(AppModule);
