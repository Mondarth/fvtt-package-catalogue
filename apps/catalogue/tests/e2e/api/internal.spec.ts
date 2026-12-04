import { INTERNAL_KEY_HEADER, INTERNAL_PATHS, deletedUserData } from '@mondarth/catalogue-internal-contract';

import { expect, test } from '@playwright/test';

import { E2E_CATALOGUE_KEY } from '../../../../accounts/tests/e2e/environment.js';

// The internal API, as the built server serves it: the accounts' key, and not the website's localisation.
test("the internal API deletes a user's catalogue data, with the accounts' key alone", async ({
  playwright,
  baseURL,
}) => {
  const internal = await playwright.request.newContext({ baseURL: baseURL ?? '' });
  const ask = (key: string) =>
    internal.post(INTERNAL_PATHS.deleteUser, {
      headers: { [INTERNAL_KEY_HEADER]: key },
      data: { userId: 'e2e-user-with-nothing' },
    });
  const deleted = await ask(E2E_CATALOGUE_KEY);
  expect(deleted.status()).toBe(200);
  expect(deletedUserData.parse(await deleted.json())).toEqual({
    savedFilters: 0,
    projects: 0,
    stars: 0,
    favourites: 0,
  });
  expect((await ask('wrong')).status()).toBe(401);
  await internal.dispose();
});
