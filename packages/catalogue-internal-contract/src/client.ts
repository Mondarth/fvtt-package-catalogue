/**
 * The catalogue, as the accounts reach it over its internal API: a {@link CatalogueInternal} that asks the catalogue's
 * server, on the deployment's own network, with the accounts' key.
 *
 * Should the catalogue not answer, or answer what this cannot read, the call throws {@link CatalogueUnavailable}: the
 * accounts say so, rather than take what was asked for done.
 */
import { INTERNAL_KEY_HEADER, INTERNAL_PATHS, deletedUserData } from './index.js';

import type { CatalogueInternal } from './index.js';

/** The catalogue could not be asked, refused, or answered what could not be read. */
export class CatalogueUnavailable extends Error {
  override readonly name = 'CatalogueUnavailable';
}

/** How the catalogue is reached. */
export interface HttpCatalogueOptions {
  /** The catalogue's address on the deployment's network, such as `http://app:3000`. */
  readonly url: string;
  /** The accounts' key. */
  readonly key: string;
  /** Fetches; the global `fetch` by default. */
  readonly fetch?: typeof fetch;
}

/**
 * The catalogue, over its internal API.
 *
 * @param options - How it is reached
 * @returns It
 */
export function httpCatalogue({ url, key, fetch: fetching = fetch }: HttpCatalogueOptions): CatalogueInternal {
  async function post(path: string, body: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await fetching(`${url}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [INTERNAL_KEY_HEADER]: key },
        body: JSON.stringify(body),
      });
    } catch (error) {
      throw new CatalogueUnavailable('The catalogue could not be asked', { cause: error });
    }
    if (!response.ok) throw new CatalogueUnavailable(`The catalogue answered ${String(response.status)}`);
    return response.json();
  }

  return {
    async deleteUser(userId) {
      const read = deletedUserData.safeParse(await post(INTERNAL_PATHS.deleteUser, { userId }));
      if (!read.success) throw new CatalogueUnavailable('The catalogue answered what could not be read');
      return read.data;
    },
  };
}
