import { readFilters, readPage } from '#lib/browse.js';
import { browseIndex, searchIndex } from '#lib/server/browse.js';
import { userBy } from '#lib/server/signed-in.js';
import { withStarred } from '#lib/server/stars.js';

import type { RequestHandler } from './$types';

/**
 * A page of the packages the search and filters in the query find, as the home page's list asks for the next as it
 * scrolls on: the website's, not the API's, its query the home page's own (`?q=dice&tag=dice&page=2`); with which of
 * them the user signed in, if anyone, starred.
 */
export const GET: RequestHandler = async ({ url, locals, request }) => {
  const [index, user] = await Promise.all([
    browseIndex(locals.store),
    userBy(locals.accounts, request.headers.get('cookie'), locals.log),
  ]);
  const page = searchIndex(index, readFilters(url.searchParams), readPage(url.searchParams));
  // With which of them the user signed in starred, theirs alone: never kept.
  const results = await withStarred(locals.store, user?.id ?? null, page);
  return Response.json(results, { headers: { 'cache-control': 'no-store' } });
};
