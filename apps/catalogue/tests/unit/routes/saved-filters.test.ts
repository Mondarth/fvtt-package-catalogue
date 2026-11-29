import { describe, expect, it, vi } from 'vitest';

import { POST as save } from '../../../src/routes/saved-filters/+server.js';
import { DELETE as remove, PATCH as rename } from '../../../src/routes/saved-filters/[id=id]/+server.js';
import { POST as restore } from '../../../src/routes/saved-filters/[id=id]/restore/+server.js';
import { invoke } from '../support/event.js';
import { mockStore } from '../support/store.js';

import type { Accounts, AccountUser } from '@mondarth/accounts-contract';

const ADA: AccountUser = { id: 'user-ada', handle: 'ada', nickname: 'Ada', role: 'user', impersonated: false };

/**
 * The accounts, saying who the cookies are for.
 * @param user - Whom, if anyone
 */
const accountsOf = (user: AccountUser | undefined) =>
  ({ userOfSession: vi.fn<Accounts['userOfSession']>(() => Promise.resolve(user)) }) as unknown as Accounts;

/** A request from someone signed in, or not, to the store given. */
const as = (
  user: AccountUser | undefined,
  {
    method = 'POST',
    body,
    store = mockStore(),
  }: { method?: string; body?: unknown; store?: ReturnType<typeof mockStore> } = {},
) => ({
  method,
  url: 'http://catalogue.test/saved-filters',
  headers: { Cookie: 'session=c1', 'Content-Type': 'application/json' },
  ...(body !== undefined && { body: JSON.stringify(body) }),
  params: { id: 7 },
  locals: { accounts: accountsOf(user), store },
});

describe('POST /saved-filters', () => {
  it('saves the search and filters, as the page writes them, as the next "Saved Filter <n>"', async () => {
    const store = mockStore();
    store.savedFilters.mockResolvedValue([
      { id: 1, name: 'Saved Filter 1', query: 'q=a' },
      { id: 2, name: 'Dice', query: 'q=b' },
    ]);
    const response = await invoke(save, as(ADA, { body: { query: 'tag=sheets&q=dice&page=2' }, store }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: 1, name: 'Saved Filter 2', query: 'q=dice&tag=sheets' });
    expect(store.savedFilters).toHaveBeenCalledWith('user-ada');
    expect(store.saveFilter).toHaveBeenCalledWith('user-ada', { name: 'Saved Filter 2', query: 'q=dice&tag=sheets' });
  });

  it('is for someone signed in, and not while an admin views the site as them', async () => {
    expect((await invoke(save, as(undefined, { body: { query: '' } }))).status).toBe(401);
    expect((await invoke(save, as({ ...ADA, impersonated: true }, { body: { query: '' } }))).status).toBe(403);
  });

  it('needs a query, and keeps no more than its most', async () => {
    expect((await invoke(save, as(ADA, { body: { nothing: 1 } }))).status).toBe(400);
    expect((await invoke(save, as(ADA))).status).toBe(400);
    const store = mockStore();
    store.savedFilters.mockResolvedValue(
      Array.from({ length: 100 }, (_, n) => ({ id: n + 1, name: `Saved Filter ${String(n + 1)}`, query: '' })),
    );
    const full = await invoke(save, as(ADA, { body: { query: 'q=dice' }, store }));
    expect(full.status).toBe(409);
    expect(store.saveFilter).not.toHaveBeenCalled();
  });
});

describe('PATCH /saved-filters/:id', () => {
  it('renames one of the user’s filters, its name trimmed', async () => {
    const store = mockStore();
    expect((await invoke(rename, as(ADA, { method: 'PATCH', body: { name: '  Dice  ' }, store }))).status).toBe(204);
    expect(store.renameFilter).toHaveBeenCalledWith('user-ada', 7, 'Dice');
  });

  it('needs a name, and a filter of the user’s, and the user signed in', async () => {
    expect((await invoke(rename, as(ADA, { method: 'PATCH', body: { name: '   ' } }))).status).toBe(400);
    expect((await invoke(rename, as(ADA, { method: 'PATCH' }))).status).toBe(400);
    expect((await invoke(rename, as(ADA, { method: 'PATCH', body: { name: 'x'.repeat(101) } }))).status).toBe(400);
    const store = mockStore();
    store.renameFilter.mockResolvedValue(false);
    expect((await invoke(rename, as(ADA, { method: 'PATCH', body: { name: 'Dice' }, store }))).status).toBe(404);
    expect((await invoke(rename, as(undefined, { method: 'PATCH', body: { name: 'Dice' } }))).status).toBe(401);
  });
});

describe('DELETE /saved-filters/:id', () => {
  it('deletes one of the user’s filters, now', async () => {
    const store = mockStore();
    expect((await invoke(remove, as(ADA, { method: 'DELETE', store }))).status).toBe(204);
    expect(store.deleteFilter).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
    store.deleteFilter.mockResolvedValue(false);
    expect((await invoke(remove, as(ADA, { method: 'DELETE', store }))).status).toBe(404);
    expect((await invoke(remove, as(undefined, { method: 'DELETE' }))).status).toBe(401);
  });
});

describe('POST /saved-filters/:id/restore', () => {
  it('restores one of the user’s filters they deleted', async () => {
    const store = mockStore();
    expect((await invoke(restore, as(ADA, { store }))).status).toBe(204);
    expect(store.restoreFilter).toHaveBeenCalledWith('user-ada', 7, expect.any(Date));
    // Those deleted in the last day.
    const since = store.restoreFilter.mock.calls[0]?.[2];
    expect(Date.now() - (since?.getTime() ?? 0)).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
    expect(Date.now() - (since?.getTime() ?? 0)).toBeLessThan(24 * 60 * 60 * 1000 + 60_000);
    store.restoreFilter.mockResolvedValue(false);
    expect((await invoke(restore, as(ADA, { store }))).status).toBe(404);
    expect((await invoke(restore, as(undefined))).status).toBe(401);
  });
});
