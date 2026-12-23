import { sql } from 'drizzle-orm';
import { jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * The tables as the queries see them. The migrations in `db/migrations` are the source of truth for
 * constraints, policies and permissions. A test compares the columns of both.
 */

const id = () =>
  uuid()
    .notNull()
    .default(sql`uuidv7()`);
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const companyId = () =>
  uuid('company_id')
    .notNull()
    .references(() => companies.id);

export const companies = pgTable('companies', {
  id: id().primaryKey(),
  name: text().notNull(),
  createdAt: createdAt(),
});

export const users = pgTable('users', {
  id: id().primaryKey(),
  phone: text().notNull().unique(),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  'memberships',
  {
    companyId: companyId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: text({ enum: ['employee', 'manager', 'hr', 'finance', 'owner'] }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.companyId, table.userId, table.role] })],
);

export const auditLog = pgTable(
  'audit_log',
  {
    companyId: companyId(),
    id: id(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    action: text().notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id'),
    before: jsonb(),
    after: jsonb(),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.companyId, table.id] })],
);
