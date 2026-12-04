import { describe, expect, it, vi } from 'vitest';

import { POST as favourite } from '../../../src/routes/favourites/+server.js';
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

function storeWithDice() {
  const store = mockStore();
  store.listing.mockResolvedValue([DICE]);
  return store;
}

/** Accounts that say this user, or none, is signed in, subscribed or not. */
const accountsOf = (user: AccountUser | null, entitled = true) =>
  ({
    userOfSession: vi.fn<Accounts['userOfSession']>(() => Promise.resolve(user ?? undefined)),
    entitlement: vi.fn<Accounts['entitlement']>(() =>
      Promise.resolve({ service: 'catalogue', entitled, active: entitled, patreon: false, paidUntil: null }),
    ),
  }) as unknown as Accounts;

const post = (body: unknown, store = storeWithDice(), accounts = accountsOf(ADA), raw?: string) =>
  invoke(favourite, {
    method: 'POST',
    url: 'http://catalogue.test/favourites',
    headers: { Cookie: 'session=c1', 'Content-Type': 'application/json' },
    body: raw ?? JSON.stringify(body),
    locals: { store, accounts },
  });

describe('POST /favourites', () => {
  it('makes a package a subscriber’s favourite, or takes it back', async () => {
    const store = storeWithDice();
    const made = await post({ type: 'module', id: 'dice-so-nice', favourite: true }, store);
    expect(made.status).toBe(200);
    expect(await made.json()).toEqual({ favourite: true });
    expect(store.setFavourite).toHaveBeenCalledWith('user-ada', { type: 'module', id: 'dice-so-nice' }, true);
    await post({ type: 'module', id: 'dice-so-nice', favourite: false }, store);
    expect(store.setFavourite).toHaveBeenLastCalledWith('user-ada', { type: 'module', id: 'dice-so-nice' }, false);
  });

  it('is a subscriber’s, signed in as themselves', async () => {
    const body = { type: 'module', id: 'dice-so-nice', favourite: true };
    expect((await post(body, undefined, accountsOf(null))).status).toBe(401);
    expect((await post(body, undefined, accountsOf(ADA, false))).status).toBe(403);
    expect((await post(body, undefined, accountsOf({ ...ADA, impersonated: true }))).status).toBe(403);
  });

  it('refuses what is not a package and whether it is a favourite, and a package the catalogue does not show', async () => {
    const store = storeWithDice();
    for (const body of [null, {}, { type: 'world', id: 'x', favourite: true }, { type: 'module', id: 'x' }])
      expect((await post(body, store)).status).toBe(400);
    expect((await post(undefined, store, undefined, '{')).status).toBe(400);
    expect((await post({ type: 'module', id: 'unheard-of', favourite: true }, store)).status).toBe(404);
    expect(store.setFavourite).not.toHaveBeenCalled();
  });
});
