/**
 * The catalogue's internal API, served from a {@link CatalogueInternal}: a request handler of the web's own `Request`
 * and `Response`, for any server, such as a SvelteKit endpoint, to hand its requests under {@link INTERNAL_API_ROOT}
 * to.
 *
 * Each endpoint takes a POST of JSON, with the accounts' key in {@link INTERNAL_KEY_HEADER}; the key is compared in
 * constant time. A request it cannot read is refused as a bad request, never passed on.
 */
import { INTERNAL_KEY_HEADER, INTERNAL_PATHS, deleteUserRequest } from './index.js';

import type { CatalogueInternal } from './index.js';

/** What the internal API is served with. */
export interface InternalApiOptions {
  /** The keys of those who may call it; several, so that a key can be rotated. */
  readonly keys: readonly string[];
}

/** A key's and a given value's equality, in a time that tells nothing of where they differ. */
function sameKey(given: string, key: string): boolean {
  let difference = given.length ^ key.length;
  for (let index = 0; index < key.length; index++) {
    difference |= (given.charCodeAt(index) || 0) ^ key.charCodeAt(index);
  }
  return difference === 0;
}

/** An error answer, as JSON. */
const refuse = (status: number, error: string) => Response.json({ error }, { status });

/**
 * The internal API's handler.
 *
 * @param catalogue - The catalogue it serves
 * @param options - Who may call it
 * @returns A handler of its requests: anything else under its root is not found
 */
export function internalApi(
  catalogue: CatalogueInternal,
  { keys }: InternalApiOptions,
): (request: Request) => Promise<Response> {
  if (keys.length === 0) throw new Error('The internal API needs at least one key');

  return async request => {
    const { pathname } = new URL(request.url);
    const given = request.headers.get(INTERNAL_KEY_HEADER) ?? '';
    // Every key is compared, so that the time says nothing of which matched.
    if (!keys.map(key => sameKey(given, key)).includes(true)) return refuse(401, 'unauthorised');
    if (pathname !== INTERNAL_PATHS.deleteUser) return refuse(404, 'not-found');
    if (request.method !== 'POST') return refuse(405, 'method-not-allowed');
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return refuse(400, 'bad-request');
    }
    const asked = deleteUserRequest.safeParse(body);
    if (!asked.success) return refuse(400, 'bad-request');
    return Response.json(await catalogue.deleteUser(asked.data.userId));
  };
}
