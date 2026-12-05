import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { drizzleStore } from '../../../../src/lib/server/store/drizzle.js';
import { BASE } from '../../../support/project-samples.js';
import { testDatabase } from '../../support/pglite.js';

import type { CatalogueStore } from '../../../../src/lib/server/store/types.js';

const DICE = { type: 'module', id: 'dice-so-nice' } as const;
const AT = new Date('2026-12-04T09:00:00.000Z');

let store: CatalogueStore;
let close: () => Promise<void>;

beforeEach(async () => {
  let db;
  ({ db, close } = await testDatabase());
  store = drizzleStore(db);
});

afterEach(async () => {
  await close();
});

/** All a user can have in the catalogue: saved filters, one deleted; projects, one deleted, with hypotheticals; a star; a favourite. */
async function everythingOf(userId: string): Promise<void> {
  await store.saveFilter(userId, { name: 'Dice', query: 'q=dice' });
  const gone = await store.saveFilter(userId, { name: 'Gone', query: 'q=gone' });
  await store.deleteFilter(userId, gone.id, AT);
  const project = await store.createProject(userId, { name: 'Saturday', base: BASE });
  await store.createHypothetical(userId, project.id, { name: 'Up to 14', setup: BASE });
  const deleted = await store.createProject(userId, { name: 'Old', base: BASE });
  await store.deleteProject(userId, deleted.id, AT);
  await store.setStar(userId, DICE, true);
  await store.setFavourite(userId, DICE, true);
}

describe('drizzleStore, deleting a user', () => {
  it('deletes everything the catalogue keeps of them, and nothing of anyone else, saying how much', async () => {
    await everythingOf('user-ada');
    await everythingOf('user-bob');
    expect(await store.deleteUserData('user-ada')).toEqual({ savedFilters: 2, projects: 2, stars: 1, favourites: 1 });

    expect(await store.savedFilters('user-ada')).toEqual([]);
    expect(await store.deletedFilters('user-ada', new Date(0))).toEqual([]);
    expect(await store.projects('user-ada')).toEqual([]);
    expect(await store.deletedProjects('user-ada', new Date(0))).toEqual([]);
    expect(await store.favouritesOf('user-ada')).toEqual([]);
    expect(await store.starredOf('user-ada', [DICE])).toEqual(new Set());
    // Their star no longer counts; another's still does.
    expect(await store.starCounts()).toEqual(new Map([['module:dice-so-nice', 1]]));

    // Another's, as it was.
    expect(await store.savedFilters('user-bob')).toHaveLength(1);
    expect((await store.projects('user-bob'))[0]?.hypotheticals).toHaveLength(1);
    expect(await store.favouritesOf('user-bob')).toEqual([DICE]);
  });

  it('deletes nothing of a user it has nothing of, or again', async () => {
    const none = { savedFilters: 0, projects: 0, stars: 0, favourites: 0 };
    expect(await store.deleteUserData('user-nobody')).toEqual(none);
    await everythingOf('user-ada');
    await store.deleteUserData('user-ada');
    expect(await store.deleteUserData('user-ada')).toEqual(none);
  });

  it('names every user it keeps anything of, once each', async () => {
    expect(await store.userIdsWithData()).toEqual([]);
    await everythingOf('user-ada');
    await store.setStar('user-bob', DICE, true);
    await store.setFavourite('user-cy', DICE, true);
    await store.saveFilter('user-dee', { name: 'Dice', query: 'q=dice' });
    await store.createProject('user-eve', { name: 'Saturday', base: BASE });
    expect(await store.userIdsWithData()).toEqual(['user-ada', 'user-bob', 'user-cy', 'user-dee', 'user-eve']);
  });
});
