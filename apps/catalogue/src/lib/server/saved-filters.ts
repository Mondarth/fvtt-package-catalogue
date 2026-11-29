/**
 * The filters users save, as the catalogue is browsed: each named, at first "Saved Filter <n>", n the least not in use,
 * and its search and filters kept as the home page's URL query, written as the page writes them. Saving, renaming,
 * deleting and restoring are a signed-in user's own, and not while an admin views the site as them.
 */
import { filtersQuery, readFilters } from '#lib/browse.js';
import { userBy } from './signed-in.js';

import type { AccountUser } from '@mondarth/accounts-contract';
import type { RequestEvent } from '@sveltejs/kit';

/** The most filters a user may keep. */
export const MOST_SAVED = 100;

export { restorableSince, UNDO_WINDOW } from './undo-window.js';

/** The longest a filter's name may be. */
export const LONGEST_NAME = 100;

/**
 * The name a new filter is given: the first of `nameOf(1)`, `nameOf(2)`, … not in use.
 * @param names - The names in use
 * @param nameOf - The name numbered so, in the user's language
 * @returns The name
 */
export function nextName(names: readonly string[], nameOf: (number: number) => string): string {
  const used = new Set(names);
  for (let number = 1; ; number++) {
    const name = nameOf(number);
    if (!used.has(name)) return name;
  }
}

/**
 * The search and filters of a query, as the home page writes them, leaving out what is no filter.
 * @param query - The query, without its `?`
 * @returns It, as the page writes it
 */
export const savedQuery = (query: string): string => filtersQuery(readFilters(new URLSearchParams(query)));

/**
 * Whose saved filters a request may change: the user signed in, unless an admin is viewing the site as them.
 * @param event - The request
 * @returns The user, or the answer that refuses the request
 */
export async function filterOwner(event: RequestEvent): Promise<AccountUser | Response> {
  const user = await userBy(event.locals.accounts, event.request.headers.get('cookie'), event.locals.log);
  if (user === null) return Response.json({ error: 'Signing in is needed' }, { status: 401 });
  if (user.impersonated)
    return Response.json({ error: 'Not while an admin views the site as someone' }, { status: 403 });
  return user;
}
