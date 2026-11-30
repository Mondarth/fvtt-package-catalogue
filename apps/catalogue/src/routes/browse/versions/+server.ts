import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { z } from 'zod';

import { browseIndex } from '#lib/server/browse.js';

import type { PackageVersions } from '#lib/projects.js';
import type { RequestHandler } from './$types';

/** Which package: `?type=system&id=dnd5e`. */
const VersionsQuery = z.object({ type: z.enum(['module', 'system']), id: z.string().min(1).max(100) });

/**
 * A package's title and every version the catalogue knows of it, newest first, as a project's setup offers them, with
 * the game systems each is for: those it declares, at the versions declared, once read from its manifest; else those
 * the listing says the package is for. The website's, not the API's.
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  const query = VersionsQuery.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return Response.json({ error: 'type and id are needed' }, { status: 400 });
  const pkg = (await browseIndex(locals.store)).byKey.get(packageKey(query.data));
  if (pkg === undefined) return Response.json({ error: 'No such package' }, { status: 404 });
  const versions: PackageVersions = {
    title: pkg.entry.title,
    versions: pkg.versions.map(version => version.version),
    systems: Object.fromEntries(
      pkg.versions.map(version => [
        version.version,
        version.loaded
          ? version.systems.map(({ id, minimum, maximum }) => ({ id, minimum, maximum }))
          : pkg.listedSystems.map(id => ({ id, minimum: null, maximum: null })),
      ]),
    ),
    unlisted: pkg.versions.filter(version => version.unlisted).map(version => version.version),
  };
  return Response.json(versions);
};
