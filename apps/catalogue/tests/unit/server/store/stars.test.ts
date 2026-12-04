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

describe('drizzleStore, for stars', () => {
  it('counts each package’s stars, one a user, and gives the count as a star is given or taken back', async () => {
    expect(await store.starCounts()).toEqual(new Map());
    expect(await store.setStar('user-ada', DICE, true)).toBe(1);
    expect(await store.setStar('user-bob', DICE, true)).toBe(2);
    // Given again, it is the one star.
    expect(await store.setStar('user-ada', DICE, true)).toBe(2);
    expect(await store.setStar('user-ada', DND, true)).toBe(1);
    expect(await store.starCounts()).toEqual(
      new Map([
        ['module:dice-so-nice', 2],
        ['system:dnd5e', 1],
      ]),
    );
    expect(await store.setStar('user-ada', DICE, false)).toBe(1);
    // Taken back again, there is none to take.
    expect(await store.setStar('user-ada', DICE, false)).toBe(1);
    expect(await store.setStar('user-bob', DICE, false)).toBe(0);
    expect(await store.starCounts()).toEqual(new Map([['system:dnd5e', 1]]));
  });

  it('says which of these packages a user starred, of the same ID and another type apart', async () => {
    await store.setStar('user-ada', DICE, true);
    await store.setStar('user-ada', { type: 'system', id: 'midi-qol' }, true);
    await store.setStar('user-bob', MIDI, true);
    expect(await store.starredOf('user-ada', [DICE, MIDI, DND])).toEqual(new Set(['module:dice-so-nice']));
    expect(await store.starredOf('user-ada', [])).toEqual(new Set());
    expect(await store.starredOf('user-cy', [DICE, MIDI])).toEqual(new Set());
  });

  it("change the listing's stamp, of their type, as a star is given or taken back", async () => {
    const stamp = async (type: 'module' | 'system') => (await store.listingStamp(type)).stars;
    expect(await stamp('module')).toEqual({ total: 0, latest: null });
    await store.setStar('user-ada', DICE, true);
    const given = await stamp('module');
    expect(given.total).toBe(1);
    expect(given.latest).toBeInstanceOf(Date);
    // Of another type, none.
    expect(await stamp('system')).toEqual({ total: 0, latest: null });
    await store.setStar('user-ada', DICE, false);
    expect(await stamp('module')).toEqual({ total: 0, latest: null });
    // Of both types, those of both.
    await store.setStar('user-ada', DND, true);
    await store.setStar('user-bob', MIDI, true);
    expect((await store.listingStamp()).stars.total).toBe(2);
  });
});
