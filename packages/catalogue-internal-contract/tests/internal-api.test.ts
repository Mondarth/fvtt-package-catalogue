import { describe, expect, it, vi } from 'vitest';

import { CatalogueUnavailable, httpCatalogue } from '../src/client.js';
import { INTERNAL_KEY_HEADER, INTERNAL_PATHS, deletedUserData } from '../src/index.js';
import { internalApi } from '../src/server.js';

import type { CatalogueInternal } from '../src/index.js';

const DELETED = { savedFilters: 2, projects: 1, stars: 5, favourites: 3 };

/** A catalogue whose user data is deleted as asked, answering how much was. */
const catalogue = () =>
  ({ deleteUser: vi.fn<CatalogueInternal['deleteUser']>(() => Promise.resolve(DELETED)) }) satisfies CatalogueInternal;

/** A client of a handler, as the accounts reach it: their requests handed straight to it. */
function connected(served: CatalogueInternal, key = 'the-key') {
  const handle = internalApi(served, { keys: ['other-key', 'the-key'] });
  const fetch = vi.fn<typeof globalThis.fetch>((input, init) => handle(new Request(input, init)));
  return { client: httpCatalogue({ url: 'http://app:3000', key, fetch }), fetch };
}

describe("the catalogue's internal API", () => {
  it("deletes a user's catalogue data, saying how much there was", async () => {
    const served = catalogue();
    const { client, fetch } = connected(served);
    expect(await client.deleteUser('user-ada')).toEqual(DELETED);
    expect(served.deleteUser).toHaveBeenCalledWith('user-ada');
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(`http://app:3000${INTERNAL_PATHS.deleteUser}`);
    expect(new Headers(init?.headers).get(INTERNAL_KEY_HEADER)).toBe('the-key');
  });

  it('is for the keys it is given, and its own paths and method alone', async () => {
    const handle = internalApi(catalogue(), { keys: ['the-key'] });
    const ask = (path: string, init: RequestInit = {}) =>
      handle(new Request(`http://app:3000${path}`, { method: 'POST', ...init }));
    const keyed = { [INTERNAL_KEY_HEADER]: 'the-key' };
    expect((await ask(INTERNAL_PATHS.deleteUser, { headers: { [INTERNAL_KEY_HEADER]: 'the-kez' } })).status).toBe(401);
    expect((await ask(INTERNAL_PATHS.deleteUser)).status).toBe(401);
    expect((await ask('/internal/v1/other', { headers: keyed })).status).toBe(404);
    expect((await ask(INTERNAL_PATHS.deleteUser, { method: 'GET', headers: keyed })).status).toBe(405);
    expect((await ask(INTERNAL_PATHS.deleteUser, { headers: keyed, body: '{' })).status).toBe(400);
    expect((await ask(INTERNAL_PATHS.deleteUser, { headers: keyed, body: '{"userId":""}' })).status).toBe(400);
  });

  it('needs a key to be served', () => {
    expect(() => internalApi(catalogue(), { keys: [] })).toThrow('at least one key');
  });

  it('is unavailable, so the client says, when the catalogue cannot be asked or answers what it should not', async () => {
    const unreachable = httpCatalogue({
      url: 'http://app:3000',
      key: 'the-key',
      fetch: () => Promise.reject(new TypeError('fetch failed')),
    });
    await expect(unreachable.deleteUser('user-ada')).rejects.toBeInstanceOf(CatalogueUnavailable);
    // Refused: a wrong key.
    await expect(connected(catalogue(), 'wrong').client.deleteUser('user-ada')).rejects.toThrow(CatalogueUnavailable);
    // An answer it cannot read.
    const garbled = httpCatalogue({
      url: 'http://app:3000',
      key: 'the-key',
      fetch: () => Promise.resolve(Response.json({ savedFilters: -1 })),
    });
    await expect(garbled.deleteUser('user-ada')).rejects.toThrow(CatalogueUnavailable);
  });

  it('counts what was deleted as numbers of none or more', () => {
    expect(deletedUserData.safeParse(DELETED).success).toBe(true);
    expect(deletedUserData.safeParse({ ...DELETED, stars: 1.5 }).success).toBe(false);
  });
});
