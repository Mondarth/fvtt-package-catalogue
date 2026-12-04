import { INTERNAL_KEY_HEADER, INTERNAL_PATHS } from '@mondarth/catalogue-internal-contract';
import { describe, expect, it } from 'vitest';

import { internalHandler } from '../../../src/lib/server/internal.js';
import { memoryLogger } from '../support/logger.js';
import { mockStore } from '../support/store.js';

const KEY = 'k'.repeat(32);

const ask = (handle: (request: Request) => Promise<Response>, body: unknown, key = KEY) =>
  handle(
    new Request(`http://app:3000${INTERNAL_PATHS.deleteUser}`, {
      method: 'POST',
      headers: { [INTERNAL_KEY_HEADER]: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

describe("the catalogue's internal API, as the catalogue serves it", () => {
  it("deletes a user's catalogue data for the accounts, logging how much", async () => {
    const store = mockStore();
    store.deleteUserData.mockResolvedValue({ savedFilters: 2, projects: 1, stars: 3, favourites: 0 });
    const log = memoryLogger();
    const response = await ask(internalHandler(store, log, [KEY]), { userId: 'user-ada' });
    expect(await response.json()).toEqual({ savedFilters: 2, projects: 1, stars: 3, favourites: 0 });
    expect(store.deleteUserData).toHaveBeenCalledWith('user-ada');
    expect(log.lines).toEqual([
      expect.objectContaining({
        level: 'info',
        message: "A user's catalogue data was deleted",
        userId: 'user-ada',
        stars: 3,
      }),
    ]);
  });

  it('is not there without keys to be called with', async () => {
    const store = mockStore();
    const response = await ask(internalHandler(store, memoryLogger(), []), { userId: 'user-ada' });
    expect(response.status).toBe(404);
    expect(store.deleteUserData).not.toHaveBeenCalled();
  });

  it('refuses a wrong key', async () => {
    expect((await ask(internalHandler(mockStore(), memoryLogger(), [KEY]), { userId: 'x' }, 'wrong')).status).toBe(401);
  });
});
