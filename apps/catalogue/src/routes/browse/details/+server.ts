import { z } from 'zod';

import { browseIndex, releaseDetails } from '#lib/server/browse.js';

import type { RequestHandler } from './$types';

/** Which release: `?type=module&id=dice-so-nice&version=5.2.1`. */
const DetailsQuery = z.object({
  type: z.enum(['module', 'system']),
  id: z.string().min(1).max(100),
  version: z.string().min(1).max(128),
});

/**
 * A release's details, as the catalogue's list shows them when an entry is opened: the website's, not the API's, for
 * anyone browsing. While the catalogue crawls the package, the page asks again, so they are never kept.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  const query = DetailsQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return Response.json({ error: 'type, id and version are needed' }, { status: 400 });
  const { type, id, version } = query.data;
  const details = await releaseDetails(locals.store, await browseIndex(locals.store), { type, id }, version);
  if (details === undefined) return Response.json({ error: 'No such release' }, { status: 404 });
  return Response.json(details, { headers: { 'cache-control': 'no-store' } });
};
