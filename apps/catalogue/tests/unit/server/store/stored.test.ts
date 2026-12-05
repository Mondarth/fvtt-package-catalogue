import { CATALOGUE_STORED } from '@mondarth/catalogue-internal-contract';
import { getTableName, is, sql } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';

import * as legacyAccounts from '../../../../src/lib/server/db/legacy/accounts-schema.js';
import * as legacySubscriptions from '../../../../src/lib/server/db/legacy/subscriptions-schema.js';
import { testDatabase } from '../../support/pglite.js';

/** The columns that say a row is a user's, or an admin's. */
const USER_COLUMNS = ['user_id', 'actor_id', 'as_user_id'];

/** Tables a user's rows are in through another's, as a project's hypotheticals are through it. */
const HELD_THROUGH = ['hypotheticals'];

/**
 * The accounts' tables as they were before they moved out, frozen until a later release drops them: not what the
 * catalogue keeps of a user now.
 */
const LEGACY: ReadonlySet<string> = new Set(
  [...Object.values(legacyAccounts), ...Object.values(legacySubscriptions)]
    .filter(value => is(value, PgTable))
    .map(table => getTableName(table)),
);

// So that nothing is kept of a user that the accounts' "What we store" page does not say.
describe('what the "What we store" page lists of the catalogue', () => {
  it("is every column of every table a user's data is in, each once", { timeout: 30_000 }, async () => {
    const { db, close } = await testDatabase();
    try {
      const { rows } = (await db.execute<{ table_name: string; column_name: string }>(sql`
        select table_name, column_name from information_schema.columns where table_schema = 'public'
      `)) as { rows: { table_name: string; column_name: string }[] };
      const kept = new Set([
        ...rows.filter(row => USER_COLUMNS.includes(row.column_name)).map(row => row.table_name),
        ...HELD_THROUGH,
      ]);
      const columns = rows
        .filter(row => kept.has(row.table_name) && !LEGACY.has(row.table_name))
        .map(row => `${row.table_name}.${row.column_name}`)
        .sort();
      expect(CATALOGUE_STORED.flatMap(item => item.columns).sort()).toEqual(columns);
    } finally {
      await close();
    }
  });
});
