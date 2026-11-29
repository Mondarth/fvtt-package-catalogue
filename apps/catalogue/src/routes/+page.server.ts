import { readFilters, readPage, SAVED_FILTERS } from '#lib/browse.js';
import { browseIndex, searchIndex } from '#lib/server/browse.js';
import { userBy } from '#lib/server/signed-in.js';

import type { PageServerLoad } from './$types';

/**
 * The catalogue, browsed: the page of packages the search and filters in the URL find, what the filters offer, and,
 * for someone signed in, the filters they saved.
 */
export const load: PageServerLoad = async ({ url, locals, request, depends }) => {
  depends(SAVED_FILTERS);
  const filters = readFilters(url.searchParams);
  const [index, user] = await Promise.all([
    browseIndex(locals.store),
    userBy(locals.accounts, request.headers.get('cookie'), locals.log),
  ]);
  return {
    filters,
    options: index.options,
    results: searchIndex(index, filters, readPage(url.searchParams)),
    savedFilters: user === null ? null : await locals.store.savedFilters(user.id),
  };
};
