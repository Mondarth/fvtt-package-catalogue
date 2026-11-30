import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import * as schema from '../../../src/lib/server/db/schema.js';

import type { Database } from '../../../src/lib/server/db/database.js';

const MIGRATIONS = new URL('../../../drizzle', import.meta.url).pathname;

/**
 * The migrated database each test's is cloned from: made once in each test worker, as starting PostgreSQL and applying
 * every migration takes seconds, which, for every test, outran the hooks' time on a busy CI runner.
 */
let template: Promise<PGlite> | undefined;

/**
 * The database every test's is cloned from, migrated once.
 * @returns It
 */
function migrated(): Promise<PGlite> {
  template ??= (async () => {
    const client = new PGlite();
    await migrate(drizzle({ client, schema, casing: 'snake_case' }), { migrationsFolder: MIGRATIONS });
    return client;
  })();
  return template;
}

/**
 * A fresh database, PostgreSQL in-process, with the migrations drizzle-kit generated applied: the tests check the
 * migrations as well as the queries. Each is a clone of one migrated once, so nothing one test writes reaches another.
 */
export async function testDatabase(): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = (await (await migrated()).clone()) as PGlite;
  const db = drizzle({ client, schema, casing: 'snake_case' });
  return { db, close: () => client.close() };
}
