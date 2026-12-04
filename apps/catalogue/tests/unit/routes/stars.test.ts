import { describe, expect, it, vi } from 'vitest';

import { browseIndex } from '../../../src/lib/server/browse.js';
import { POST as star } from '../../../src/routes/stars/+server.js';
import { invoke } from '../support/event.js';
import { mockStore } from '../support/store.js';

import type { Accounts, AccountUser } from '@mondarth/accounts-contract';
import type { ListedEntry } from '../../../src/lib/server/store/types.js';

const ADA: AccountUser = { id: 'user-ada', handle: 'ada', nickname: null, role: 'user', impersonated: false };

const DICE: ListedEntry = {
  ref: { type: 'module', id: 'dice-so-nice' },
  listed: true,
  title: 'Dice So Nice!',
  summary: null,
  author: null,
  url: null,
  tags: [],
  systems: [],
  premium: false,
  exclusive: false,
  latest: null,
  versions: [],
};

/** A store listing Dice So Nice!, whose star count after a change is 5. */
function storeWithDice() {
  const store = mockStore();
  store.listing.mockResolvedValue([DICE]);
  store.setStar.mockResolvedValue(5);
  return store;
}

const accountsOf = (user: AccountUser | null) =>
  ({
    userOfSession: vi.fn<Accounts['userOfSession']>(() => Promise.resolve(user ?? undefined)),
  }) as unknown as Accounts;

const post = (body: unknown, store = storeWithDice(), user: AccountUser | null = ADA) =>
  invoke(star, {
    method: 'POST',
    url: 'http://catalogue.test/stars',
    headers: { Cookie: 'session=c1', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    locals: { store, accounts: accountsOf(user) },
  });

describe('POST /stars', () => {
  it('gives a package the user’s star, or takes it back, and gives the count now', async () => {
    const store = storeWithDice();
    const given = await post({ type: 'module', id: 'dice-so-nice', starred: true }, store);
    expect(given.status).toBe(200);
    expect(await given.json()).toEqual({ stars: 5, starred: true });
    expect(store.setStar).toHaveBeenCalledWith('user-ada', { type: 'module', id: 'dice-so-nice' }, true);
    // Counted at once in the index the search orders by.
    await Promise.resolve();
    expect((await browseIndex(store)).byKey.get('module:dice-so-nice')?.entry.stars).toBe(5);
    const taken = await post({ type: 'module', id: 'dice-so-nice', starred: false }, store);
    expect(await taken.json()).toEqual({ stars: 5, starred: false });
    expect(store.setStar).toHaveBeenLastCalledWith('user-ada', { type: 'module', id: 'dice-so-nice' }, false);
  });

  it('is for someone signed in, as themselves', async () => {
    expect((await post({ type: 'module', id: 'dice-so-nice', starred: true }, undefined, null)).status).toBe(401);
    expect(
      (await post({ type: 'module', id: 'dice-so-nice', starred: true }, undefined, { ...ADA, impersonated: true }))
        .status,
    ).toBe(403);
  });

  it('refuses what is not a package and whether it is starred, and a package the catalogue does not show', async () => {
    const store = storeWithDice();
    for (const body of [null, {}, { type: 'world', id: 'x', starred: true }, { type: 'module', id: 'x' }])
      expect((await post(body, store)).status).toBe(400);
    // Not JSON at all.
    const garbled = await invoke(star, {
      method: 'POST',
      url: 'http://catalogue.test/stars',
      headers: { Cookie: 'session=c1', 'Content-Type': 'application/json' },
      body: '{',
      locals: { store, accounts: accountsOf(ADA) },
    });
    expect(garbled.status).toBe(400);
    expect((await post({ type: 'module', id: 'unheard-of', starred: true }, store)).status).toBe(404);
    expect(store.setStar).not.toHaveBeenCalled();
  });
});
