/**
 * Who is signed in to the catalogue's website, as the accounts tell it by the request's cookies: Mondarth's one
 * session cookie, shared by every application's subdomain. Should the accounts not answer, the page is shown as to
 * someone not signed in, and the failure logged: the catalogue's pages need no one signed in.
 */
import type { Accounts, AccountUser } from '@mondarth/accounts-contract';

import type { Subscription } from '../browse.js';
import type { Logger } from './log.js';

/** The service a subscription to the catalogue is to. */
export const CATALOGUE_SERVICE = 'catalogue';

export type { Subscription };

/** Who is signed in, as the pages show them. */
export interface SignedIn {
  /** The name they are shown by: their nickname, or else their handle. */
  readonly name: string;
  readonly admin: boolean;
  /** Whether an admin is viewing the site as them. */
  readonly impersonated: boolean;
  /** Where they stand with the catalogue's subscription. */
  readonly subscription: Subscription;
}

/**
 * The user signed in, if anyone, as the accounts give them.
 *
 * @param accounts - The accounts, if the catalogue has them
 * @param cookie - The request's `Cookie` header, if any
 * @param log - Where a failure to ask is logged
 * @returns The user, or null
 */
export async function userBy(
  accounts: Accounts | undefined,
  cookie: string | null,
  log: Logger,
): Promise<AccountUser | null> {
  if (accounts === undefined || cookie === null || cookie === '') return null;
  try {
    return (await accounts.userOfSession(cookie)) ?? null;
  } catch (error) {
    log.warn('The accounts could not say who is signed in', { error });
    return null;
  }
}

/**
 * Where a user stands with the catalogue's subscription.
 *
 * @param accounts - The accounts
 * @param user - The user
 * @param log - Where a failure to ask is logged
 * @returns Where, or null if the accounts could not say
 */
export async function subscriptionOf(accounts: Accounts, user: AccountUser, log: Logger): Promise<Subscription> {
  try {
    const { entitled, paidUntil } = await accounts.entitlement(user, CATALOGUE_SERVICE);
    if (entitled) return 'active';
    return paidUntil === null ? 'none' : 'lapsed';
  } catch (error) {
    log.warn('The accounts could not say what the subscription gives', { error });
    return null;
  }
}

/**
 * Who is signed in, if anyone, and where they stand with the catalogue's subscription.
 *
 * @param accounts - The accounts, if the catalogue has them
 * @param cookie - The request's `Cookie` header, if any
 * @param log - Where a failure to ask is logged
 * @returns Who, or null
 */
export async function signedInBy(
  accounts: Accounts | undefined,
  cookie: string | null,
  log: Logger,
): Promise<SignedIn | null> {
  const user = await userBy(accounts, cookie, log);
  if (user === null || accounts === undefined) return null;
  return {
    name: user.nickname ?? user.handle,
    admin: user.role === 'admin',
    impersonated: user.impersonated,
    subscription: await subscriptionOf(accounts, user, log),
  };
}
