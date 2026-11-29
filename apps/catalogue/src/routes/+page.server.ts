import { readFilters, readPage } from '#lib/browse.js';
import { browseIndex, searchIndex } from '#lib/server/browse.js';

import type { PageServerLoad } from './$types';

/** The catalogue, browsed: the page of packages the search and filters in the URL find, and what the filters offer. */
export const load: PageServerLoad = async ({ url, locals }) => {
  const filters = readFilters(url.searchParams);
  const index = await browseIndex(locals.store);
  return { filters, options: index.options, results: searchIndex(index, filters, readPage(url.searchParams)) };
};
