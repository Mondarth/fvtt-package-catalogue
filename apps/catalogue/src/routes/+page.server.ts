import { foundryOrder } from '@mondarth/fvtt-resolver';

import { readFilters, readPage, SAVED_FILTERS } from '#lib/browse.js';
import { PROJECTS } from '#lib/projects.js';
import { browseIndex, searchIndex } from '#lib/server/browse.js';
import { userBy } from '#lib/server/signed-in.js';
import { withStarred } from '#lib/server/stars.js';
import { restorableSince } from '#lib/server/undo-window.js';

import type { PageServerLoad } from './$types';

/**
 * The catalogue, browsed: the page of packages the search and filters in the URL find, what the filters offer, and,
 * for someone signed in, which of the packages shown they starred, the filters they saved and their projects, and those of each they deleted in the last day,
 * which can be restored.
 */
export const load: PageServerLoad = async ({ url, locals, request, depends }) => {
  depends(SAVED_FILTERS);
  depends(PROJECTS);
  const filters = readFilters(url.searchParams);
  const [index, user] = await Promise.all([
    browseIndex(locals.store),
    userBy(locals.accounts, request.headers.get('cookie'), locals.log),
  ]);
  return {
    filters,
    options: index.options,
    results: await withStarred(locals.store, user?.id ?? null, searchIndex(index, filters, readPage(url.searchParams))),
    savedFilters: user === null ? null : await locals.store.savedFilters(user.id),
    deletedFilters: user === null ? null : await locals.store.deletedFilters(user.id, restorableSince(new Date())),
    projects: user === null ? null : await locals.store.projects(user.id),
    deletedProjects: user === null ? null : await locals.store.deletedProjects(user.id, restorableSince(new Date())),
    // Those of projects still there: a project restored brings its own back.
    deletedHypotheticals:
      user === null ? null : await locals.store.deletedHypotheticals(user.id, restorableSince(new Date())),
    // Foundry VTT's builds, newest first, as a project's setup offers them.
    coreVersions:
      user === null
        ? null
        : (await locals.store.coreReleases())
            .map(release => release.version)
            .sort((a, b) => foundryOrder.compare(b, a)),
  };
};
