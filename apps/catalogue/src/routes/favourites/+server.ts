import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';

import { browseIndex } from '#lib/server/browse.js';
import { projectEditor } from '#lib/server/projects.js';
import { FavouriteRequest } from '#lib/server/stars.js';

import type { RequestHandler } from './$types';

/**
 * Makes a package the catalogue shows one of the subscriber's favourites, or takes it back: `{ type, id, favourite }`.
 * Favourites are a subscriber's, as projects are: someone whose subscription lapsed keeps theirs, but makes no more.
 */
export const POST: RequestHandler = async event => {
  const subscriber = await projectEditor(event);
  if (subscriber instanceof Response) return subscriber;
  const asked = FavouriteRequest.safeParse(await event.request.json().catch(() => null));
  if (!asked.success)
    return Response.json({ error: 'A module or game system, and whether it is a favourite' }, { status: 400 });
  const { type, id, favourite } = asked.data;
  // Only a package the catalogue shows, as it is browsed.
  if (!(await browseIndex(event.locals.store)).byKey.has(packageKey({ type, id })))
    return Response.json({ error: 'No such package' }, { status: 404 });
  await event.locals.store.setFavourite(subscriber.id, { type, id }, favourite);
  return Response.json({ favourite });
};
