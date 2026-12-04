import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { drizzleStore } from '../../../../src/lib/server/store/drizzle.js';
import { testDatabase } from '../../support/pglite.js';

import type { PackageRef } from '@mondarth/fvtt-package-catalogue-contract';
import type { CatalogueStore } from '../../../../src/lib/server/store/types.js';

const DICE: PackageRef = { type: 'module', id: 'dice-so-nice' };
const MIDI: PackageRef = { type: 'module', id: 'midi-qol' };
const DND: PackageRef = { type: 'system', id: 'dnd5e' };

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

describe('drizzleStore, for favourites', () => {
  it('keeps a user’s favourites, one each, in the order made, and lets them be taken back', async () => {
    expect(await store.favouritesOf('user-ada')).toEqual([]);
    await store.setFavourite('user-ada', MIDI, true);
    await store.setFavourite('user-ada', DND, true);
    // Made again, it is the one, where it was.
    await store.setFavourite('user-ada', MIDI, true);
    await store.setFavourite('user-bob', DICE, true);
    expect(await store.favouritesOf('user-ada')).toEqual([MIDI, DND]);
    await store.setFavourite('user-ada', MIDI, false);
    // Taken back again, there is none to take.
    await store.setFavourite('user-ada', MIDI, false);
    expect(await store.favouritesOf('user-ada')).toEqual([DND]);
    expect(await store.favouritesOf('user-bob')).toEqual([DICE]);
  });
});
