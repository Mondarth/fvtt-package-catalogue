import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { z } from 'zod';

import { browseIndex } from '#lib/server/browse.js';

import type { RequestHandler } from './$types';

/** Which package: `?type=system&id=dnd5e`. */
const VersionsQuery = z.object({ type: z.enum(['module', 'system']), id: z.string().min(1).max(100) });

/**
 * A package's title and every version the catalogue knows of it, newest first, as a project's setup offers them: the
 * website's, not the API's.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  const query = VersionsQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return Response.json({ error: 'type and id are needed' }, { status: 400 });
  const pkg = (await browseIndex(locals.store)).byKey.get(packageKey(query.data));
  if (pkg === undefined) return Response.json({ error: 'No such package' }, { status: 404 });
  return Response.json({ title: pkg.entry.title, versions: pkg.versions.map(version => version.version) });
};
