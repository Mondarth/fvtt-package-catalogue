import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';

import { browseIndex, noteStars } from '#lib/server/browse.js';
import { filterOwner } from '#lib/server/saved-filters.js';
import { StarRequest } from '#lib/server/stars.js';

import type { RequestHandler } from './$types';

/**
 * Gives a package the catalogue shows the star of the user signed in, or takes it back: `{ type, id, starred }`. It
 * answers with the package's stars now, and whether the user's is among them.
 */
export const POST: RequestHandler = async event => {
  const user = await filterOwner(event);
  if (user instanceof Response) return user;
  const asked = StarRequest.safeParse(await event.request.json().catch(() => null));
  if (!asked.success)
    return Response.json({ error: 'A module or game system, and whether it is starred' }, { status: 400 });
  const { type, id, starred } = asked.data;
  // Only a package the catalogue shows, as it is browsed.
  if (!(await browseIndex(event.locals.store)).byKey.has(packageKey({ type, id })))
    return Response.json({ error: 'No such package' }, { status: 404 });
  const stars = await event.locals.store.setStar(user.id, { type, id }, starred);
  // Counted at once, in what the search shows and orders by, not when the index is next made.
  noteStars(event.locals.store, { type, id }, stars);
  return Response.json({ stars, starred });
};
