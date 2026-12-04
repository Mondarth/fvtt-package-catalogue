/**
 * What a user marks packages with as the catalogue is browsed: stars, which anyone signed in may give a package the
 * catalogue shows, one each, and take back; and favourites, a subscriber's own. A package's star count is in the browse
 * index; which the user starred, or made favourites, is asked of the store for the packages shown, never kept.
 */
import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { z } from 'zod';

import { subscriptionOf, userBy } from './signed-in.js';

import type { RequestEvent } from '@sveltejs/kit';
import type { BrowseResults, FavouritePackage, Subscription } from '../browse.js';
import type { BrowseIndex } from './browse.js';
import type { CatalogueStore } from './store/types.js';

/** What giving or taking back a star is asked with. */
export const StarRequest = z.object({
  type: z.enum(['module', 'system']),
  id: z.string().min(1).max(200),
  starred: z.boolean(),
});

/** What making a package a favourite, or taking it back, is asked with. */
export const FavouriteRequest = z.object({
  type: z.enum(['module', 'system']),
  id: z.string().min(1).max(200),
  favourite: z.boolean(),
});

/** Who is browsing, signed in: their id, and where they stand with the catalogue's subscription. */
export interface Viewer {
  readonly userId: string;
  readonly subscription: Subscription;
}

/**
 * Who is browsing, if anyone is signed in.
 *
 * @param event - The request
 * @returns Them, or null
 */
export async function viewerOf(event: Pick<RequestEvent, 'locals' | 'request'>): Promise<Viewer | null> {
  const { accounts, log } = event.locals;
  const user = await userBy(accounts, event.request.headers.get('cookie'), log);
  if (user === null || accounts === undefined) return null;
  return { userId: user.id, subscription: await subscriptionOf(accounts, user, log) };
}

/**
 * A page of results, saying which of its packages the viewer starred; as it was for someone not signed in. Which are a
 * subscriber's favourites the page knows from their favourites, which it is given whole (`favouritesFor`).
 *
 * @param store - The catalogue
 * @param viewer - Who is browsing, if anyone
 * @param results - The page
 * @returns The page, with what they starred
 */
export async function withStarred(
  store: CatalogueStore,
  viewer: Viewer | null,
  results: BrowseResults,
): Promise<BrowseResults> {
  if (viewer === null) return results;
  const starred = await store.starredOf(
    viewer.userId,
    results.entries.map(({ type, id }) => ({ type, id })),
  );
  return { ...results, starred: [...starred] };
}

/**
 * A subscriber's favourites, those the catalogue shows, in the order made, by their titles; one whose subscription
 * lapsed keeps theirs, read-only. None for anyone else.
 *
 * @param store - The catalogue
 * @param index - The browse index, for what it shows and their titles
 * @param viewer - Who is browsing, if anyone
 * @returns Their favourites, or null
 */
export async function favouritesFor(
  store: CatalogueStore,
  index: BrowseIndex,
  viewer: Viewer | null,
): Promise<FavouritePackage[] | null> {
  if (viewer === null || (viewer.subscription !== 'active' && viewer.subscription !== 'lapsed')) return null;
  return (await store.favouritesOf(viewer.userId)).flatMap(ref => {
    const shown = index.byKey.get(packageKey(ref));
    return shown === undefined ? [] : [{ type: shown.entry.type, id: shown.entry.id, title: shown.entry.title }];
  });
}
