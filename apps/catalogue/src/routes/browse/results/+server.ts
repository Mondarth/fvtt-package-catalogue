import { readFilters, readPage } from '#lib/browse.js';
import { browseIndex, searchIndex } from '#lib/server/browse.js';

import type { RequestHandler } from './$types';

/**
 * A page of the packages the search and filters in the query find, as the home page's list asks for the next as it
 * scrolls on: the website's, not the API's, its query the home page's own (`?q=dice&tag=dice&page=2`).
 */
export const GET: RequestHandler = async ({ url, locals }) => {
  const index = await browseIndex(locals.store);
  const results = searchIndex(index, readFilters(url.searchParams), readPage(url.searchParams));
  return Response.json(results, { headers: { 'cache-control': 'no-store' } });
};
