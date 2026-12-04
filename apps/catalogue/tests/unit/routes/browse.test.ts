import { describe, expect, it, vi } from 'vitest';

import { NO_FILTERS } from '../../../src/lib/browse.js';
import { GET as details } from '../../../src/routes/browse/details/+server.js';
import { GET as results } from '../../../src/routes/browse/results/+server.js';
import { GET as versions } from '../../../src/routes/browse/versions/+server.js';
import { GET as requires } from '../../../src/routes/browse/requires/+server.js';
import { load } from '../../../src/routes/+page.server.js';
import { fakeEvent, invoke } from '../support/event.js';
import { mockStore } from '../support/store.js';

import type { Accounts } from '@mondarth/accounts-contract';
import type { PageServerLoadEvent } from '../../../src/routes/$types.js';
import type { ListedEntry } from '../../../src/lib/server/store/types.js';

const DICE: ListedEntry = {
  ref: { type: 'module', id: 'dice-so-nice' },
  listed: true,
  title: 'Dice So Nice!',
  summary: null,
  author: 'JDW',
  url: null,
  tags: ['dice'],
  systems: [],
  premium: false,
  exclusive: false,
  latest: null,
  versions: [{ version: '5.2.1', minimum: '13', maximum: null, verified: null, manifest: null, notes: null }],
};

/** A store whose listing has Dice So Nice!. */
function storeWithDice() {
  const store = mockStore();
  store.listing.mockResolvedValue([DICE]);
  return store;
}

describe('the home page', () => {
  it('is given the search and filters in its URL, what they offer, and the page of packages they find', async () => {
    const store = storeWithDice();
    const result = await load(
      fakeEvent<PageServerLoadEvent>({ url: 'http://catalogue.test/?q=dice&page=3', locals: { store } }),
    );
    expect(result).toEqual({
      filters: { ...NO_FILTERS, query: 'dice' },
      options: { generations: [], systems: [], tags: [{ id: 'dice', count: 1 }] },
      results: {
        entries: [
          {
            type: 'module',
            id: 'dice-so-nice',
            title: 'Dice So Nice!',
            author: 'JDW',
            summary: null,
            tags: ['dice'],
            premium: false,
            listed: true,
            stars: 0,
            versions: ['5.2.1'],
          },
        ],
        total: 1,
        page: 1,
        pages: 1,
        // Signed out: none starred.
        starred: null,
      },
      favourites: null,
      savedFilters: null,
      deletedFilters: null,
      projects: null,
      deletedProjects: null,
      deletedHypotheticals: null,
      coreVersions: null,
    });
  });
});

describe('the home page, for someone signed in', () => {
  it('is given the filters they saved too, and those they deleted in the last day', async () => {
    const store = storeWithDice();
    store.savedFilters.mockResolvedValue([{ id: 3, name: 'Dice', query: 'q=dice' }]);
    // Foundry VTT's builds, newest first, however the store gives them.
    store.coreReleases.mockResolvedValue([
      { version: '13.348', generation: 13, channel: 'stable' },
      { version: '14.360', generation: 14, channel: 'stable' },
      { version: '13.351', generation: 13, channel: 'stable' },
    ]);
    const accounts = {
      userOfSession: vi.fn<Accounts['userOfSession']>(() =>
        Promise.resolve({ id: 'user-ada', handle: 'ada', nickname: null, role: 'user', impersonated: false }),
      ),
    } as unknown as Accounts;
    const result = await load(
      fakeEvent<PageServerLoadEvent>({ headers: { Cookie: 'session=c1' }, locals: { store, accounts } }),
    );
    expect(result).toMatchObject({ savedFilters: [{ id: 3, name: 'Dice', query: 'q=dice' }], deletedFilters: [] });
    expect(store.savedFilters).toHaveBeenCalledWith('user-ada');
    // Those deleted in the last day.
    expect(store.deletedFilters).toHaveBeenCalledWith('user-ada', expect.any(Date));
    expect(result).toMatchObject({ projects: [], deletedProjects: [], deletedHypotheticals: [] });
    expect(store.projects).toHaveBeenCalledWith('user-ada');
    expect(store.deletedProjects).toHaveBeenCalledWith('user-ada', expect.any(Date));
    expect(store.deletedHypotheticals).toHaveBeenCalledWith('user-ada', expect.any(Date));
    expect(result).toMatchObject({ coreVersions: ['14.360', '13.351', '13.348'] });
  });

  it('says which of the packages shown they starred', async () => {
    const store = storeWithDice();
    store.starredOf.mockResolvedValue(new Set(['module:dice-so-nice']));
    const accounts = {
      userOfSession: vi.fn<Accounts['userOfSession']>(() =>
        Promise.resolve({ id: 'user-ada', handle: 'ada', nickname: null, role: 'user', impersonated: false }),
      ),
    } as unknown as Accounts;
    const result = await load(
      fakeEvent<PageServerLoadEvent>({ headers: { Cookie: 'session=c1' }, locals: { store, accounts } }),
    );
    expect(result).toMatchObject({ results: { starred: ['module:dice-so-nice'] } });
    expect(store.starredOf).toHaveBeenCalledWith('user-ada', [{ type: 'module', id: 'dice-so-nice' }]);
  });
});

/** Accounts that say Ada is signed in, and where she stands with the subscription. */
function accountsFor(standing: 'active' | 'lapsed' | 'none') {
  return {
    userOfSession: vi.fn<Accounts['userOfSession']>(() =>
      Promise.resolve({ id: 'user-ada', handle: 'ada', nickname: null, role: 'user', impersonated: false }),
    ),
    entitlement: vi.fn<Accounts['entitlement']>(() =>
      Promise.resolve({
        service: 'catalogue',
        entitled: standing === 'active',
        active: standing === 'active',
        patreon: false,
        paidUntil: standing === 'none' ? null : new Date('2026-12-31T00:00:00.000Z'),
      }),
    ),
  } as unknown as Accounts;
}

describe('the home page, for a subscriber', () => {
  const homeFor = (standing: 'active' | 'lapsed' | 'none', store = storeWithDice()) =>
    load(
      fakeEvent<PageServerLoadEvent>({
        headers: { Cookie: 'session=c1' },
        locals: { store, accounts: accountsFor(standing) },
      }),
    );

  it('lists their favourites, those the catalogue shows, by title', async () => {
    const store = storeWithDice();
    store.favouritesOf.mockResolvedValue([
      { type: 'module', id: 'dice-so-nice' },
      // One the catalogue no longer shows is left out.
      { type: 'module', id: 'gone' },
    ]);
    expect(await homeFor('active', store)).toMatchObject({
      favourites: [{ type: 'module', id: 'dice-so-nice', title: 'Dice So Nice!' }],
    });
    expect(store.favouritesOf).toHaveBeenCalledWith('user-ada');
  });

  it('lists a lapsed subscriber’s favourites, to keep, but offers no more', async () => {
    const store = storeWithDice();
    store.favouritesOf.mockResolvedValue([{ type: 'module', id: 'dice-so-nice' }]);
    expect(await homeFor('lapsed', store)).toMatchObject({ favourites: [{ id: 'dice-so-nice' }] });
  });

  it('has none for someone who never subscribed', async () => {
    const store = storeWithDice();
    expect(await homeFor('none', store)).toMatchObject({ favourites: null });
    expect(store.favouritesOf).not.toHaveBeenCalled();
  });
});

describe('GET /browse/results', () => {
  it('gives a page of what the search and filters in its query find, never to be kept', async () => {
    const response = await invoke(results, {
      url: 'http://catalogue.test/browse/results?q=dice&type=module&page=2',
      locals: { store: storeWithDice() },
    });
    expect(response.headers.get('cache-control')).toBe('no-store');
    // One page of them, and so the first, however far past it the query asks.
    expect(await response.json()).toMatchObject({
      total: 1,
      page: 1,
      pages: 1,
      entries: [{ id: 'dice-so-nice' }],
      starred: null,
    });
  });

  it('says which of them the user signed in starred', async () => {
    const store = storeWithDice();
    store.starredOf.mockResolvedValue(new Set(['module:dice-so-nice']));
    const accounts = {
      userOfSession: vi.fn<Accounts['userOfSession']>(() =>
        Promise.resolve({ id: 'user-ada', handle: 'ada', nickname: null, role: 'user', impersonated: false }),
      ),
    } as unknown as Accounts;
    const response = await invoke(results, {
      url: 'http://catalogue.test/browse/results?q=dice',
      headers: { Cookie: 'session=c1' },
      locals: { store, accounts },
    });
    expect(await response.json()).toMatchObject({ starred: ['module:dice-so-nice'] });
  });
});

describe('GET /browse/versions', () => {
  const get = (query: string, store = storeWithDice()) =>
    invoke(versions, { url: `http://catalogue.test/browse/versions?${query}`, locals: { store } });

  it('gives a package’s title and every version the catalogue knows of it', async () => {
    const response = await get('type=module&id=dice-so-nice');
    expect(await response.json()).toEqual({
      title: 'Dice So Nice!',
      versions: ['5.2.1'],
      systems: { '5.2.1': [] },
      unlisted: [],
    });
  });

  it('gives the game systems each version is for: those declared, once read, else those the listing gives', async () => {
    const store = mockStore();
    store.listing.mockResolvedValue([{ ...DICE, systems: ['dnd5e'] }]);
    store.browseReleases.mockResolvedValue([
      {
        package: { type: 'module', id: 'dice-so-nice' },
        version: '5.3.0',
        minimum: '13',
        verified: null,
        maximum: null,
        loaded: true,
        // Published ahead of Foundry's listing.
        unlisted: true,
        systems: [{ id: 'pf2e', minimum: '6', maximum: null }],
      },
    ]);
    expect(await (await get('type=module&id=dice-so-nice', store)).json()).toEqual({
      title: 'Dice So Nice!',
      versions: ['5.3.0', '5.2.1'],
      systems: {
        '5.3.0': [{ id: 'pf2e', minimum: '6', maximum: null }],
        '5.2.1': [{ id: 'dnd5e', minimum: null, maximum: null }],
      },
      unlisted: ['5.3.0'],
    });
  });

  it('says what is missing, and when there is no such package', async () => {
    expect((await get('type=world&id=x')).status).toBe(400);
    expect((await get('type=module&id=nothing')).status).toBe(404);
  });
});

describe('GET /browse/requires', () => {
  it('gives the modules a release needs, or says what is missing', async () => {
    const get = (query: string) =>
      invoke(requires, { url: `http://catalogue.test/browse/requires?${query}`, locals: { store: storeWithDice() } });
    expect(await (await get('type=module&id=dice-so-nice&version=5.2.1')).json()).toEqual([]);
    expect((await get('type=module&id=dice-so-nice')).status).toBe(400);
  });
});

describe('GET /browse/details', () => {
  const get = (query: string, store = storeWithDice()) =>
    invoke(details, { url: `http://catalogue.test/browse/details?${query}`, locals: { store } });

  it("gives a release's details, never to be kept", async () => {
    const response = await get('type=module&id=dice-so-nice&version=5.2.1');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toMatchObject({ version: '5.2.1', declared: false, crawling: true });
  });

  it('says what is missing from what was asked', async () => {
    const response = await get('type=world&id=dice-so-nice');
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'type, id and version are needed' });
  });

  it('says when there is no such release', async () => {
    const response = await get('type=module&id=dice-so-nice&version=0.0.1');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'No such release' });
  });
});
