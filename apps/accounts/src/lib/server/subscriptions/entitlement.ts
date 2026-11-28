/**
 * What a user may use of a service, as the applications ask over the internal API: an admin always may; anyone else
 * while they have access to it, by the time their credits give it or a service above it (see `store.ts`), or by a
 * Patreon tier mapped to it or to one above it (see `patreon.ts`).
 */
import { givenBy } from './services.js';

import type { PatreonChecker } from './patreon.js';
import type { SubscriptionStatus, SubscriptionStore } from './store.js';

/** Whether a user has access to a service: by their credits, until when, and by Patreon. */
export interface Subscribed extends SubscriptionStatus {
  /** The service. */
  readonly service: string;
  /** Whether Patreon gives them access to the service now, by a tier mapped to it or to one above it. */
  readonly patreon: boolean;
}

/** Whether a user has access to a service, as of a time. */
export type SubscribedOf = (userId: string, service: string, now: Date) => Promise<Subscribed>;

/** What a user may use of a service. */
export interface Entitlement extends Subscribed {
  /** Whether they may use it: by their credits or Patreon, or as an admin. */
  readonly entitled: boolean;
}

/**
 * Whether a user has access to a service, by their credits, and by Patreon where it is set up.
 *
 * @param store - The subscriptions
 * @param patreon - Patreon, if the accounts offer it
 * @returns How to know it
 */
export function subscribedBy(
  store: Pick<SubscriptionStore, 'status' | 'services'>,
  patreon?: Pick<PatreonChecker, 'status'>,
): SubscribedOf {
  return async (userId, service, now) => {
    const [status, viaPatreon, services] = await Promise.all([
      store.status(userId, service, now),
      patreon === undefined ? undefined : patreon.status(userId, { now }),
      store.services(),
    ]);
    const giving = givenBy(services, service);
    return {
      service,
      ...status,
      patreon: (viaPatreon?.services ?? []).some(given => giving.includes(given)),
    };
  };
}

/** A user, as far as their entitlement goes. */
export interface Entitled {
  readonly id: string;
  readonly role?: string | null | undefined;
}

/** How long a user's entitlement is kept before it is read again, in milliseconds: a revocation takes this long. */
export const ENTITLEMENT_CACHE_MS = 60_000;

/** The most entitlements kept at once, a user's of a service each; the oldest goes first. */
const CACHED_ENTITLEMENTS = 10_000;

/**
 * Entitlements for the internal API, each user's of each service kept for {@link ENTITLEMENT_CACHE_MS}, so that a
 * client's every request does not read its user's subscription.
 *
 * @param subscribed - How to know whether a user has access to a service
 * @param isAdmin - Whether a user is an admin
 * @param now - The time now, in milliseconds since the epoch
 * @returns What the API asks
 */
export function cachedEntitlements(
  subscribed: SubscribedOf,
  isAdmin: (user: Entitled) => boolean,
  now: () => number = Date.now,
): (user: Entitled, service: string) => Promise<Entitlement> {
  const kept = new Map<string, { readonly until: number; readonly entitlement: Promise<Entitlement> }>();
  return (user, service) => {
    const at = now();
    const key = `${user.id}\u0000${service}`;
    const found = kept.get(key);
    if (found !== undefined && found.until > at) return found.entitlement;
    const entitlement = subscribed(user.id, service, new Date(at)).then(status => ({
      ...status,
      entitled: isAdmin(user) || status.active || status.patreon,
    }));
    kept.delete(key);
    if (kept.size >= CACHED_ENTITLEMENTS) {
      // A Map keeps the order of insertion: the first key is the oldest.
      const [oldest] = kept.keys();
      // A full map has a first key.
      /* v8 ignore next */
      if (oldest !== undefined) kept.delete(oldest);
    }
    kept.set(key, { until: at + ENTITLEMENT_CACHE_MS, entitlement });
    return entitlement;
  };
}
