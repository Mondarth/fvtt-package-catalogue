/**
 * The `handle` hook of signing in: Better Auth answers its own paths, under `/auth`, and every page of the website is
 * given who is signed in, if anyone is. The API and the health check are passed through untouched: they are not signed
 * in to.
 */
import type { Handle } from '@sveltejs/kit/hooks';

import { addressOf } from '../http/address.js';
import { isSitePath, isWebhookPath } from '../http/paths.js';
import { AUTH_PATH } from './auth.js';
import { isAdmin } from './permissions.js';

import type { AccessRecorder } from './access.js';
import type { AuditStore } from './audit.js';
import type { KnownIdentities } from './identities.js';
import type { BanNotices } from './ban-notice.js';
import type { PatreonChecker } from '../subscriptions/patreon.js';
import type { StripeGateway } from '../subscriptions/stripe.js';
import type { SubscriptionStore } from '../subscriptions/store.js';
import type { Auth } from './auth.js';
import type { AccountsStore } from './store.js';

/** What the website's pages are given besides signing in. */
export interface AccountsHandleOptions {
  readonly accounts: AccountsStore;
  /** The providers the sign-in page offers. */
  readonly providers: readonly string[];
  readonly audit: AuditStore;
  /** The users who are admins whatever their role (`ADMIN_USER_IDS`). */
  readonly adminUserIds: readonly string[];
  /** Reads the notice a banned user's sign-in comes back with. */
  readonly banNotices: BanNotices;
  readonly subscriptions: SubscriptionStore;
  /** Patreon, if the catalogue offers it as a way to be subscribed (see `subscriptions/patreon.ts`). */
  readonly patreon?: PatreonChecker | undefined;
  /** Stripe, if the catalogue sells subscription time through it (see `subscriptions/stripe.ts`). */
  readonly stripe?: StripeGateway | undefined;
  /** Records the access of users whose payments are disputed (see `access.ts`). */
  readonly access: AccessRecorder;
  /** The identities every account was known by, against abuse. */
  readonly identities: KnownIdentities;
  /** The other applications' origins, which a visitor may be sent back to once signed in. */
  readonly appOrigins?: readonly string[] | undefined;
}

/** Where the admin pages are. */
const ADMIN_PATH = '/admin';

/** The requests that only read: an admin page refuses them itself, from its layout, with the site's own 404. */
const READING = new Set(['GET', 'HEAD']);

/**
 * Whether a path is the admin pages'.
 *
 * @param pathname - The request's path, as the URL gives it
 * @returns Whether it is under {@link ADMIN_PATH}, decoded
 */
export function isAdminPath(pathname: string): boolean {
  // As SvelteKit routes it: decoded, so that no spelling of it, such as `/%61dmin`, passes for another path. One that
  // cannot be decoded is taken as it is.
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // Left as it is.
  }
  return path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`);
}

/**
 * Whether a path is Better Auth's.
 *
 * @param pathname - The request's path
 * @returns Whether it is under {@link AUTH_PATH}
 */
export function isAuthPath(pathname: string): boolean {
  return pathname === AUTH_PATH || pathname.startsWith(`${AUTH_PATH}/`);
}

/**
 * The hook.
 *
 * @param auth - Better Auth, as the website uses it
 * @param options - The accounts' tables, the providers offered, the audit log and the admins named
 * @returns The hook
 */
export function createAccountsHandle(auth: Auth, options: AccountsHandleOptions): Handle {
  const { accounts, providers, audit, adminUserIds, banNotices, subscriptions, patreon, stripe, access, identities } =
    options;
  const appOrigins = options.appOrigins ?? [];
  return async ({ event, resolve }) => {
    // No one, until the session says otherwise: an API request's error page, such as its 404, renders the website's
    // layout, which reads them.
    event.locals.user = null;
    event.locals.session = null;
    event.locals.isAdmin = false;
    const { pathname } = event.url;
    if (isAuthPath(pathname)) return auth.handler(event.request);
    // A payment provider's webhook: no one is signed in to it, but it changes subscriptions.
    if (isWebhookPath(pathname)) {
      event.locals.subscriptions = subscriptions;
      event.locals.audit = audit;
      event.locals.stripe = stripe;
      event.locals.access = access;
      event.locals.identities = identities;
      return resolve(event);
    }
    if (!isSitePath(pathname)) return resolve(event);

    event.locals.auth = auth;
    event.locals.appOrigins = appOrigins;
    event.locals.accounts = accounts;
    event.locals.providers = providers;
    event.locals.audit = audit;
    event.locals.adminUserIds = adminUserIds;
    event.locals.banNotices = banNotices;
    event.locals.subscriptions = subscriptions;
    event.locals.patreon = patreon;
    event.locals.stripe = stripe;
    event.locals.identities = identities;
    event.locals.access = access;
    // Reading the session may renew it, which sets its cookie again.
    const { headers, response: found } = await auth.api.getSession({
      headers: event.request.headers,
      returnHeaders: true,
    });
    event.locals.user = found?.user ?? null;
    event.locals.session = found?.session ?? null;
    event.locals.isAdmin = found !== null && isAdmin(found.user, adminUserIds);
    // The admin pages' actions, and any other change there, for admins alone, before any page's code runs: their
    // layout's check runs only as a page loads, which SvelteKit does after an action. Answered as if there were none.
    if (isAdminPath(pathname) && !event.locals.isAdmin && !READING.has(event.request.method)) {
      return new Response('Not Found', { status: 404 });
    }
    // Their own use of the site, recorded while a payment of theirs is disputed; not an admin's viewing it as them.
    if (found !== null && typeof found.session.impersonatedBy !== 'string') {
      const seen = {
        kind: 'site',
        path: pathname,
        client: 'website',
        ipAddress: addressOf(event),
        userAgent: event.request.headers.get('user-agent'),
      } as const;
      await access.seen(found.user.id, found.session.id, seen);
      await access.record(found.user.id, seen);
    }
    const response = await resolve(event);
    for (const cookie of headers.getSetCookie()) response.headers.append('Set-Cookie', cookie);
    return response;
  };
}
