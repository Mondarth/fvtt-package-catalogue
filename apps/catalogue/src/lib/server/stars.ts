/**
 * Stars: a signed-in user may give a package the catalogue shows one star, and take it back. A package's count is in
 * the browse index, a minute old at most; which the user starred is asked of the store for the packages shown.
 */
import { z } from 'zod';

import type { BrowseResults } from '../browse.js';
import type { CatalogueStore } from './store/types.js';

/** What giving or taking back a star is asked with. */
export const StarRequest = z.object({
  type: z.enum(['module', 'system']),
  id: z.string().min(1).max(200),
  starred: z.boolean(),
});

/**
 * A page of results, saying which of its packages the user signed in starred; as it was for someone not signed in.
 *
 * @param store - The catalogue
 * @param userId - The user signed in, if anyone
 * @param results - The page
 * @returns The page, with what they starred
 */
export async function withStarred(
  store: CatalogueStore,
  userId: string | null,
  results: BrowseResults,
): Promise<BrowseResults> {
  if (userId === null) return results;
  const starred = await store.starredOf(
    userId,
    results.entries.map(({ type, id }) => ({ type, id })),
  );
  return { ...results, starred: [...starred] };
}
