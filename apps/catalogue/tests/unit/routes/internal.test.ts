import { INTERNAL_KEY_HEADER, INTERNAL_PATHS } from '@mondarth/catalogue-internal-contract';
import { describe, expect, it } from 'vitest';

import { fallback } from '../../../src/routes/internal/[...path]/+server.js';
import { invoke } from '../support/event.js';
import { mockStore } from '../support/store.js';

const KEY = 'k'.repeat(32);

describe('/internal', () => {
  it("serves the accounts' requests with the keys the server was given, and nothing without", async () => {
    const store = mockStore();
    const ask = (internalKeys: string[]) =>
      invoke(fallback, {
        method: 'POST',
        url: `http://app:3000${INTERNAL_PATHS.deleteUser}`,
        headers: { [INTERNAL_KEY_HEADER]: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user-ada' }),
        locals: { store, internalKeys },
      });
    expect((await ask([KEY])).status).toBe(200);
    expect(store.deleteUserData).toHaveBeenCalledWith('user-ada');
    expect((await ask([])).status).toBe(404);
  });
});
