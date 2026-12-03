/**
 * The catalogue's admin pages: for admins, signed in as themselves. Anyone else, signed in or not, and an admin viewing
 * the site as someone, is answered as if there were nothing there, so that they are not told the pages exist.
 */
import { userBy } from './signed-in.js';

import type { AccountUser } from '@mondarth/accounts-contract';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The admin making a request, as themselves.
 *
 * @param event - The request
 * @returns The admin, or null for anyone else
 */
export async function adminBy(event: RequestEvent): Promise<AccountUser | null> {
  const user = await userBy(event.locals.accounts, event.request.headers.get('cookie'), event.locals.log);
  return user !== null && user.role === 'admin' && !user.impersonated ? user : null;
}
