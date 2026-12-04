import { internalHandler } from '#lib/server/internal.js';

import type { RequestHandler } from './$types';

/**
 * The internal API (`@mondarth/catalogue-internal-contract`): the accounts' requests, on the deployment's own network,
 * with their key. It answers every method, refusing all but its own; without keys, nothing is there.
 */
export const fallback: RequestHandler = ({ request, locals }) =>
  internalHandler(locals.store, locals.log, locals.internalKeys)(request);
