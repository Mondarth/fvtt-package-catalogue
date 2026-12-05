/**
 * The catalogue's internal API (`@mondarth/catalogue-internal-contract`), as the catalogue serves it: what the accounts
 * may do to its data of a user, on the deployment's own network, with their key. Without keys to be called with, it
 * is not there: every request under it is not found.
 */
import { internalApi } from '@mondarth/catalogue-internal-contract/server';

import type { CatalogueInternal } from '@mondarth/catalogue-internal-contract';
import type { Logger } from './log.js';
import type { CatalogueStore } from './store/types.js';

/**
 * The catalogue, as its internal API serves it.
 *
 * @param store - The catalogue's store
 * @param log - Where what is done is logged
 * @returns It
 */
export function catalogueInternal(store: CatalogueStore, log: Logger): CatalogueInternal {
  return {
    async deleteUser(userId) {
      const deleted = await store.deleteUserData(userId);
      log.info("A user's catalogue data was deleted", { userId, ...deleted });
      return deleted;
    },
  };
}

/**
 * The internal API's handler: the accounts' requests, with one of the keys; none, and it is not there.
 *
 * @param store - The catalogue's store
 * @param log - Where what is done is logged
 * @param keys - The keys it may be called with
 * @returns The handler
 */
export function internalHandler(
  store: CatalogueStore,
  log: Logger,
  keys: readonly string[],
): (request: Request) => Promise<Response> {
  if (keys.length === 0) return () => Promise.resolve(Response.json({ error: 'not-found' }, { status: 404 }));
  return internalApi(catalogueInternal(store, log), { keys });
}
