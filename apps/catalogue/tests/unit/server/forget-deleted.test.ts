import { describe, expect, it, vi } from 'vitest';

import { forgetDeletedUsers } from '../../../src/lib/server/forget-deleted.js';
import { memoryLogger } from '../support/logger.js';
import { mockStore } from '../support/store.js';

import type { Accounts } from '@mondarth/accounts-contract';

const ONE = { savedFilters: 1, projects: 1, stars: 2, favourites: 0 };

/** Accounts that have the users named here, and no others. */
const accountsWith = (...kept: string[]) => ({
  missingUsers: vi.fn<Accounts['missingUsers']>(ids => Promise.resolve(ids.filter(id => !kept.includes(id)))),
});

describe("forgetting deleted users' catalogue data", () => {
  it('says whose data it would delete, deleting none, unless told to', async () => {
    const store = mockStore();
    store.userIdsWithData.mockResolvedValue(['user-ada', 'user-gone', 'user-gone-too']);
    const log = memoryLogger();
    expect(await forgetDeletedUsers({ store, accounts: accountsWith('user-ada'), log, apply: false })).toEqual({
      users: 3,
      missing: ['user-gone', 'user-gone-too'],
      deleted: null,
    });
    expect(store.deleteUserData).not.toHaveBeenCalled();
  });

  it("deletes the data of users the accounts say there are not, and no one else's, adding up what it deleted", async () => {
    const store = mockStore();
    store.userIdsWithData.mockResolvedValue(['user-ada', 'user-gone', 'user-gone-too']);
    store.deleteUserData.mockResolvedValue(ONE);
    const log = memoryLogger();
    expect(await forgetDeletedUsers({ store, accounts: accountsWith('user-ada'), log, apply: true })).toEqual({
      users: 3,
      missing: ['user-gone', 'user-gone-too'],
      deleted: { savedFilters: 2, projects: 2, stars: 4, favourites: 0 },
    });
    expect(store.deleteUserData.mock.calls.map(([id]) => id)).toEqual(['user-gone', 'user-gone-too']);
    expect(log.lines).toEqual([
      expect.objectContaining({
        level: 'info',
        message: "A deleted user's catalogue data was deleted",
        userId: 'user-gone',
      }),
      expect.objectContaining({ userId: 'user-gone-too' }),
    ]);
  });

  it('asks the accounts of a thousand users at a time', async () => {
    const store = mockStore();
    store.userIdsWithData.mockResolvedValue(Array.from({ length: 2500 }, (_, i) => `user-${String(i)}`));
    const accounts = accountsWith();
    const { missing } = await forgetDeletedUsers({ store, accounts, log: memoryLogger(), apply: false });
    expect(accounts.missingUsers.mock.calls.map(([ids]) => ids.length)).toEqual([1000, 1000, 500]);
    expect(missing).toHaveLength(2500);
  });

  it('deletes nothing when the accounts cannot be asked', async () => {
    const store = mockStore();
    store.userIdsWithData.mockResolvedValue(['user-gone']);
    const accounts = { missingUsers: vi.fn<Accounts['missingUsers']>(() => Promise.reject(new Error('Unreachable'))) };
    await expect(forgetDeletedUsers({ store, accounts, log: memoryLogger(), apply: true })).rejects.toThrow(
      'Unreachable',
    );
    expect(store.deleteUserData).not.toHaveBeenCalled();
  });

  it('asks nothing where it keeps no one’s data', async () => {
    const store = mockStore();
    const accounts = accountsWith();
    expect(await forgetDeletedUsers({ store, accounts, log: memoryLogger(), apply: true })).toEqual({
      users: 0,
      missing: [],
      deleted: { savedFilters: 0, projects: 0, stars: 0, favourites: 0 },
    });
    expect(accounts.missingUsers).not.toHaveBeenCalled();
  });
});
