import { filterOwner, restorableSince } from '#lib/server/saved-filters.js';

import type { RequestHandler } from './$types';

/** Restores one of the signed-in user's saved filters they deleted in the last day: deleting it is undone. */
export const POST: RequestHandler = async event => {
  const owner = await filterOwner(event);
  if (owner instanceof Response) return owner;
  const restored = await event.locals.store.restoreFilter(owner.id, event.params.id, restorableSince(new Date()));
  return restored ? new Response(null, { status: 204 }) : Response.json({ error: 'No such filter' }, { status: 404 });
};
