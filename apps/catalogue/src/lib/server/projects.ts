/**
 * Projects, on the server: who may change them, and how many they may keep. Changing a project is a subscriber's, as
 * the accounts' entitlement to the catalogue says, and not while an admin views the site as them; viewing one is
 * anyone's who has it, as one whose subscription lapsed keeps theirs, read-only.
 */
import { CATALOGUE_SERVICE } from './signed-in.js';
import { filterOwner } from './saved-filters.js';

import type { AccountUser } from '@mondarth/accounts-contract';
import type { RequestEvent } from '@sveltejs/kit';

/** The most projects a user may keep. */
export const MOST_PROJECTS = 50;

/** The most hypotheticals a project may have. */
export const MOST_HYPOTHETICALS = 20;

/**
 * Who may change projects by a request: the user signed in, a subscriber, unless an admin is viewing the site as them.
 * @param event - The request
 * @returns The user, or the answer that refuses the request
 */
export async function projectEditor(event: RequestEvent): Promise<AccountUser | Response> {
  const { accounts, log } = event.locals;
  // Without the accounts, no one is signed in.
  if (accounts === undefined) return Response.json({ error: 'Signing in is needed' }, { status: 401 });
  const owner = await filterOwner(event);
  if (owner instanceof Response) return owner;
  try {
    const entitlement = await accounts.entitlement(owner, CATALOGUE_SERVICE);
    if (entitlement.entitled) return owner;
  } catch (error) {
    log.warn('The accounts could not say what the subscription gives', { error });
    return Response.json({ error: 'The accounts could not say what the subscription gives' }, { status: 503 });
  }
  return Response.json({ error: 'A subscription is needed' }, { status: 403 });
}
