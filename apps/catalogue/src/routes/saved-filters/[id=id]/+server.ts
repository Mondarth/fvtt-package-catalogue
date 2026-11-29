import { z } from 'zod';

import { filterOwner, LONGEST_NAME } from '#lib/server/saved-filters.js';

import type { RequestHandler } from './$types';

/** A saved filter's new name. */
const RenameRequest = z.object({ name: z.string().trim().min(1).max(LONGEST_NAME) });

/** Renames one of the signed-in user's saved filters. */
export const PATCH: RequestHandler = async event => {
  const owner = await filterOwner(event);
  if (owner instanceof Response) return owner;
  const asked = RenameRequest.safeParse(await event.request.json().catch(() => null));
  if (!asked.success) return Response.json({ error: 'A name is needed' }, { status: 400 });
  const renamed = await event.locals.store.renameFilter(owner.id, event.params.id, asked.data.name);
  return renamed ? new Response(null, { status: 204 }) : Response.json({ error: 'No such filter' }, { status: 404 });
};

/** Deletes one of the signed-in user's saved filters, which can be restored for a day. */
export const DELETE: RequestHandler = async event => {
  const owner = await filterOwner(event);
  if (owner instanceof Response) return owner;
  const deleted = await event.locals.store.deleteFilter(owner.id, event.params.id, new Date());
  return deleted ? new Response(null, { status: 204 }) : Response.json({ error: 'No such filter' }, { status: 404 });
};
