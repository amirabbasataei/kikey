import { migrateDatabase } from './database/migrations.ts';

const applied = await migrateDatabase();
console.log(applied.length > 0 ? `Applied ${applied.join(', ')}` : 'The database is up to date');
