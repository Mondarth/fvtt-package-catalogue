import { z } from 'zod';

import { browseIndex, requiredModules } from '#lib/server/browse.js';

import type { RequestHandler } from './$types';

/** Which release: `?type=module&id=midi-qol&version=13.0.53`. */
const RequiresQuery = z.object({
  type: z.enum(['module', 'system']),
  id: z.string().min(1).max(100),
  version: z.string().min(1).max(128),
});

/**
 * The modules a release needs, and those they need, each at the newest version the catalogue knows that the need admits,
 * as a project takes them in with it: the website's, not the API's.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  const query = RequiresQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return Response.json({ error: 'type, id and version are needed' }, { status: 400 });
  const { type, id, version } = query.data;
  return Response.json(await requiredModules(locals.store, await browseIndex(locals.store), { type, id }, version));
};
