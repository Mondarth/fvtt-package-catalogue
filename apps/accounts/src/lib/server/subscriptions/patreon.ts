/**
 * Patreon, as a way to be subscribed: a user with a Patreon account linked has access, while Patreon says they are an
 * active patron of Mondarth's campaign, to the services the admins map their pledge's tiers to; a pledge of no tier, of
 * at least the lowest published tier's amount, counts as that tier. It makes no credits: it is asked, with the user's
 * own token, as they use what a subscription gives.
 *
 * - **Kept a day.** Patreon's answer is kept in `patreon_memberships` for {@link CHECK_EVERY_MS}, then asked again.
 * - **When Patreon cannot be asked,** the last answer still counts for {@link GRACE_MS} past that day, Patreon asked
 *   again each time; after that, the user is not subscribed by Patreon until it answers.
 * - **When Patreon no longer takes the token,** or the token may not read memberships, the user is not subscribed by
 *   Patreon at once, and is asked to link it again, which forgets what was kept.
 *
 * The campaign's tiers are listed with its creator's token (`fetchTiers`), which Patreon gives the client's creator,
 * and kept (`patreon_tiers`), each with the services it gives (`patreon_tier_services`). Patreon gives a new refresh
 * token with each refresh, so the creator's tokens, once used, are kept in the database, the environment's seeding them.
 *
 * Patreon's API, version 2: `GET /api/oauth2/v2/identity`, with the user's memberships, their campaigns and the tiers
 * they are entitled to, for which the token needs the `identity.memberships` scope; `GET /api/oauth2/v2/campaigns/{id}`,
 * with its tiers, for the creator; and `POST /api/oauth2/token`, to refresh the creator's token.
 */
import { and, asc, eq, notInArray } from 'drizzle-orm';

import { accounts } from '../accounts/schema.js';
import { catalogueSettings, patreonMemberships, patreonTierServices, patreonTiers } from './schema.js';

import type { Database } from '../db/database.js';
import type { PatreonFailure } from './schema.js';

/** How long Patreon's answer is kept before it is asked again. */
export const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

/** How long past that the last answer still counts while Patreon cannot be asked. */
export const GRACE_MS = 72 * 60 * 60 * 1000;

/** Patreon's provider id, as Better Auth knows it. */
export const PATREON = 'patreon';

/** Patreon's own address. */
export const PATREON_URL = 'https://www.patreon.com';

/**
 * One of Patreon's paths, at its address or a stand-in's, keeping the stand-in's own path, such as `/__dev/patreon`.
 *
 * @param base - Patreon's address
 * @param path - The path, such as `/oauth2/authorize`
 * @returns The URL
 */
export function patreonUrl(base: string, path: string): URL {
  return new URL(`${base.replace(/\/+$/, '')}${path}`);
}

/** The scopes a Patreon sign-in or link asks for: who the user is, their email, and their memberships. */
export const PATREON_SCOPES = ['identity', 'identity[email]', 'identity.memberships'] as const;

/** The setting the creator's tokens are kept under, once used. */
export const CREATOR_TOKEN_SETTING = 'patreon_creator_token';

/**
 * The setting the services the least pledge gave were kept under: the lowest tier takes them as the tiers are first
 * listed, if none is mapped yet.
 */
export const LEGACY_SERVICES_SETTING = 'patreon_services';

/** The campaign creator's tokens, and the client's credentials to refresh them. */
export interface PatreonCreator {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly clientId: string;
  readonly clientSecret: string;
}

/** A tier of the campaign, as Patreon listed it, with the services it gives. */
export interface PatreonTier {
  readonly id: string;
  readonly title: string;
  /** What it costs a month, in the minor unit of the campaign's currency. */
  readonly amount: number;
  readonly published: boolean;
  readonly fetchedAt: Date;
  readonly services: readonly string[];
}

/** A tier, as the campaign's listing gives it. */
export type ListedTier = Pick<PatreonTier, 'id' | 'title' | 'amount' | 'published'>;

/** A membership, as Patreon last said and when. */
export type PatreonMembership = typeof patreonMemberships.$inferSelect;

/** What Patreon's identity endpoint says of the user's membership of the campaign. */
export interface PatreonAnswer {
  readonly patronStatus: string | null;
  readonly amount: number | null;
  readonly nextChargeAt: Date | null;
  /** The campaign's tiers they are entitled to, by id. */
  readonly tierIds: string[];
}

/** A user's Patreon, as the website shows it. */
export interface PatreonStatus {
  /** Whether they have a Patreon account linked. */
  readonly linked: boolean;
  /** Whether it subscribes them now: to one service at least. */
  readonly subscribed: boolean;
  /** The services it gives them access to now, as their tiers are mapped. */
  readonly services: readonly string[];
  /** What Patreon last said, if it has been asked. */
  readonly membership: PatreonMembership | null;
}

/** Not linked, so not subscribed by Patreon. */
const UNLINKED: PatreonStatus = { linked: false, subscribed: false, services: [], membership: null };

/**
 * The user's membership of the campaign, from Patreon's identity endpoint's answer: none if they are not a member.
 *
 * @param answer - The endpoint's JSON
 * @param campaignId - The catalogue's campaign
 * @returns The membership, or `undefined` for an answer that is not the endpoint's
 */
export function readMembership(answer: unknown, campaignId: string): PatreonAnswer | undefined {
  if (typeof answer !== 'object' || answer === null || !('data' in answer)) return undefined;
  const included: unknown = (answer as { included?: unknown }).included ?? [];
  if (!Array.isArray(included)) return undefined;
  const member = included.find((item: unknown): boolean => {
    const { type, relationships } = item as {
      type?: unknown;
      relationships?: { campaign?: { data?: { id?: unknown } } };
    };
    return type === 'member' && relationships?.campaign?.data?.id === campaignId;
  }) as { attributes?: Record<string, unknown>; relationships?: Record<string, unknown> } | undefined;
  if (member === undefined) return { patronStatus: null, amount: null, nextChargeAt: null, tierIds: [] };
  const entitled = (member.relationships?.currently_entitled_tiers as { data?: unknown } | undefined)?.data;
  const {
    patron_status: status,
    currently_entitled_amount_cents: cents,
    next_charge_date: next,
  } = member.attributes ?? {};
  return {
    patronStatus: typeof status === 'string' ? status : null,
    amount: typeof cents === 'number' && Number.isInteger(cents) ? cents : null,
    nextChargeAt: typeof next === 'string' && !Number.isNaN(Date.parse(next)) ? new Date(next) : null,
    tierIds: Array.isArray(entitled)
      ? entitled.flatMap((tier: unknown) => {
          const { id } = tier as { id?: unknown };
          return typeof id === 'string' ? [id] : [];
        })
      : [],
  };
}

/**
 * The campaign's tiers, from Patreon's campaign endpoint's answer.
 *
 * @param answer - The endpoint's JSON
 * @returns The tiers, or `undefined` for an answer that is not the endpoint's
 */
export function readTiers(answer: unknown): ListedTier[] | undefined {
  if (typeof answer !== 'object' || answer === null || !('data' in answer)) return undefined;
  const included: unknown = (answer as { included?: unknown }).included ?? [];
  if (!Array.isArray(included)) return undefined;
  return included.flatMap((item: unknown) => {
    const { type, id, attributes } = item as { type?: unknown; id?: unknown; attributes?: Record<string, unknown> };
    const { title, amount_cents: cents, published } = attributes ?? {};
    if (type !== 'tier' || typeof id !== 'string' || typeof cents !== 'number' || !Number.isInteger(cents)) return [];
    return [{ id, title: typeof title === 'string' ? title : id, amount: cents, published: published === true }];
  });
}

/**
 * Whether a membership counts now: an active patron, as Patreon last said, that answer no older than a day, or, while
 * Patreon cannot be asked, than a day and the grace.
 *
 * @param membership - What Patreon last said, if anything
 * @param now - The time now
 * @returns Whether it counts
 */
export function subscribes(membership: PatreonMembership | null, now: Date): boolean {
  if (membership?.checkedAt == null) return false;
  if (membership.failure === 'revoked' || membership.failure === 'scope') return false;
  const age = now.getTime() - membership.checkedAt.getTime();
  return age <= CHECK_EVERY_MS + GRACE_MS && membership.patronStatus === 'active_patron';
}

/**
 * The services a membership gives access to now: those its tiers are mapped to; a pledge of no tier, of at least the
 * lowest published tier's amount, counts as that tier.
 *
 * @param membership - What Patreon last said, if anything
 * @param tiers - The campaign's tiers, with their services
 * @param now - The time now
 * @returns The services, each once; none for a membership that does not count
 */
export function servicesOf(membership: PatreonMembership | null, tiers: readonly PatreonTier[], now: Date): string[] {
  if (membership === null || !subscribes(membership, now)) return [];
  const [lowest] = tiers.filter(tier => tier.published).sort((a, b) => a.amount - b.amount);
  const ids =
    membership.tierIds.length > 0
      ? membership.tierIds
      : lowest !== undefined && (membership.amount ?? 0) >= lowest.amount
        ? [lowest.id]
        : [];
  return [...new Set(tiers.filter(tier => ids.includes(tier.id)).flatMap(tier => tier.services))].sort();
}

/** What the checker is given. */
export interface PatreonOptions {
  readonly db: Database;
  /** The catalogue's campaign; none, and Patreon subscribes no one. */
  readonly campaignId: string | undefined;
  /** Patreon's address: its own, but for the end-to-end tests' stand-in. */
  readonly baseUrl?: string;
  /** The user's Patreon token, refreshed if it has expired; throws if it cannot be had. */
  readonly accessToken: (userId: string, accountId: string) => Promise<string>;
  /** The campaign creator's tokens, to list its tiers; none, and they cannot be listed. */
  readonly creator?: PatreonCreator | undefined;
  readonly fetch?: typeof fetch;
}

/** Patreon, as the website and the API ask it. */
export interface PatreonChecker {
  /**
   * The user's Patreon: asked again if what was kept is a day old, or has failed, or if asked to.
   *
   * @param userId - The user
   * @param options - The time now, and whether to ask again whatever was kept
   */
  status(userId: string, options?: { readonly now?: Date; readonly force?: boolean }): Promise<PatreonStatus>;
  /** The campaign's tiers, as last listed, the cheapest first, each with the services it gives. */
  tiers(): Promise<PatreonTier[]>;
  /**
   * Lists the campaign's tiers again, with its creator's token, and keeps them: a tier gone is forgotten, with what it
   * was mapped to. Where none is mapped yet, the lowest published takes the services the least pledge gave.
   *
   * @returns The tiers; `unavailable` with no campaign or creator's token, or `failed` if Patreon would not list them
   */
  fetchTiers(now?: Date): Promise<PatreonTier[] | 'unavailable' | 'failed'>;
  /**
   * Sets the services a tier gives.
   *
   * @returns What it gave before; `undefined` for no such tier
   */
  mapTier(tierId: string, services: readonly string[]): Promise<string[] | undefined>;
  /** Forgets what Patreon said of a user, as when they link it again or unlink it. */
  forget(userId: string): Promise<void>;
  /** The id of the user's Patreon account, as Better Auth keeps it, if they have one linked. */
  accountOf(userId: string): Promise<string | undefined>;
  /** What was kept of the user's Patreon, without asking it: for the admin pages. */
  kept(userId: string, now?: Date): Promise<PatreonStatus>;
}

/**
 * Forget what Patreon last said of an account's user, if it is a Patreon account: Better Auth's account hooks call it.
 *
 * @param db - The database
 * @param account - The account
 * @param account.providerId - Its provider
 * @param account.userId - Its user
 */
export async function forgetPatreonOf(
  db: Database,
  account: { readonly providerId: string; readonly userId: string },
): Promise<void> {
  if (account.providerId === PATREON) {
    await db.delete(patreonMemberships).where(eq(patreonMemberships.userId, account.userId));
  }
}

/**
 * Patreon, over the database.
 *
 * @param options - The database, the campaign, and how to ask Patreon
 * @returns The checker
 */
export function patreonChecker(options: PatreonOptions): PatreonChecker {
  const { db, campaignId, baseUrl = PATREON_URL, accessToken, creator } = options;
  const send = options.fetch ?? globalThis.fetch.bind(globalThis);
  /** The askings under way, so that requests at once share one. */
  const asking = new Map<string, Promise<PatreonMembership>>();

  /** A setting's value, if it is set. */
  async function setting(key: string): Promise<unknown> {
    const [found] = await db
      .select({ value: catalogueSettings.value })
      .from(catalogueSettings)
      .where(eq(catalogueSettings.key, key));
    return found?.value;
  }

  async function tiers(): Promise<PatreonTier[]> {
    const [rows, links] = await Promise.all([
      db.select().from(patreonTiers).orderBy(asc(patreonTiers.amount), asc(patreonTiers.title)),
      db.select().from(patreonTierServices).orderBy(asc(patreonTierServices.serviceId)),
    ]);
    return rows.map(row => ({
      ...row,
      services: links.filter(({ tierId }) => tierId === row.id).map(({ serviceId }) => serviceId),
    }));
  }

  /** The creator's tokens now: those kept, if the environment's are those they were refreshed from, else its own. */
  async function creatorTokens(given: PatreonCreator): Promise<{ access: string; refresh: string }> {
    const kept = (await setting(CREATOR_TOKEN_SETTING)) as
      { seed?: unknown; access?: unknown; refresh?: unknown } | undefined;
    return kept?.seed === given.accessToken && typeof kept.access === 'string' && typeof kept.refresh === 'string'
      ? { access: kept.access, refresh: kept.refresh }
      : { access: given.accessToken, refresh: given.refreshToken };
  }

  /**
   * Refreshes the creator's token, keeping the new tokens.
   * @returns The new access token; none if Patreon would not refresh it
   */
  async function refreshCreator(given: PatreonCreator, refresh: string): Promise<string | undefined> {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refresh,
      client_id: given.clientId,
      client_secret: given.clientSecret,
    });
    const response = await send(patreonUrl(baseUrl, '/api/oauth2/token'), { method: 'POST', body }).catch(
      () => undefined,
    );
    if (response?.ok !== true) return undefined;
    const tokens = (await response.json().catch(() => undefined)) as
      { access_token?: unknown; refresh_token?: unknown } | undefined;
    if (typeof tokens?.access_token !== 'string' || typeof tokens.refresh_token !== 'string') return undefined;
    const value = { seed: given.accessToken, access: tokens.access_token, refresh: tokens.refresh_token };
    await db
      .insert(catalogueSettings)
      .values({ key: CREATOR_TOKEN_SETTING, value, updatedBy: PATREON })
      .onConflictDoUpdate({ target: catalogueSettings.key, set: { value, updatedBy: PATREON, updatedAt: new Date() } });
    return tokens.access_token;
  }

  /** Keeps the campaign's tiers as listed, forgetting those gone; the lowest takes the least pledge's services. */
  async function keepTiers(listed: readonly ListedTier[], now: Date): Promise<void> {
    await db.transaction(async tx => {
      const ids = listed.map(({ id }) => id);
      await (ids.length === 0
        ? tx.delete(patreonTiers)
        : tx.delete(patreonTiers).where(notInArray(patreonTiers.id, ids)));
      for (const tier of listed) {
        const row = { ...tier, fetchedAt: now };
        await tx.insert(patreonTiers).values(row).onConflictDoUpdate({ target: patreonTiers.id, set: row });
      }
      const legacy = (await tx
        .select({ value: catalogueSettings.value })
        .from(catalogueSettings)
        .where(eq(catalogueSettings.key, LEGACY_SERVICES_SETTING))) as { value: unknown }[];
      const [lowest] = listed.filter(tier => tier.published).sort((a, b) => a.amount - b.amount);
      const [{ value } = { value: undefined }] = legacy;
      if (lowest === undefined || !Array.isArray(value)) return;
      if ((await tx.select().from(patreonTierServices).limit(1)).length === 0) {
        const services = value.filter((service: unknown) => typeof service === 'string');
        if (services.length > 0) {
          await tx.insert(patreonTierServices).values(services.map(serviceId => ({ tierId: lowest.id, serviceId })));
        }
      }
      await tx.delete(catalogueSettings).where(eq(catalogueSettings.key, LEGACY_SERVICES_SETTING));
    });
  }

  async function kept(userId: string): Promise<PatreonMembership | null> {
    const [found] = await db.select().from(patreonMemberships).where(eq(patreonMemberships.userId, userId));
    return found ?? null;
  }

  async function keep(row: PatreonMembership): Promise<PatreonMembership> {
    await db
      .insert(patreonMemberships)
      .values(row)
      .onConflictDoUpdate({ target: patreonMemberships.userId, set: { ...row } });
    return row;
  }

  /** Ask Patreon, and keep what it says, or why it could not be asked. */
  async function ask(
    campaign: string,
    userId: string,
    accountId: string,
    scope: string | null,
    before: PatreonMembership | null,
    now: Date,
  ): Promise<PatreonMembership> {
    const failed = (failure: PatreonFailure) =>
      keep({
        userId,
        patronStatus: before?.patronStatus ?? null,
        amount: before?.amount ?? null,
        nextChargeAt: before?.nextChargeAt ?? null,
        checkedAt: before?.checkedAt ?? null,
        askedAt: now,
        failure,
        tierIds: before?.tierIds ?? [],
      });
    // A token given before the catalogue asked for memberships may not read them: the user links Patreon again.
    if (!(scope ?? '').split(/[\s,]+/).includes('identity.memberships')) return failed('scope');
    let token: string;
    try {
      token = await accessToken(userId, accountId);
    } catch {
      // Refreshing the token asks Patreon too: whether it could not, or would not, the grace covers it.
      return failed('unreachable');
    }
    const url = patreonUrl(baseUrl, '/api/oauth2/v2/identity');
    url.searchParams.set('include', 'memberships.campaign,memberships.currently_entitled_tiers');
    url.searchParams.set('fields[member]', 'patron_status,currently_entitled_amount_cents,next_charge_date');
    let response: Response;
    try {
      response = await send(url, { headers: { authorization: `Bearer ${token}` } });
    } catch {
      return failed('unreachable');
    }
    if (response.status === 401) return failed('revoked');
    if (response.status === 403) return failed('scope');
    if (!response.ok) return failed('unreachable');
    const answer = readMembership(await response.json().catch(() => undefined), campaign);
    if (answer === undefined) return failed('unreachable');
    return keep({ userId, ...answer, checkedAt: now, askedAt: now, failure: null });
  }

  /** A linked user's Patreon, from what it said: the services it gives them, as their tiers are mapped. */
  async function statusOf(membership: PatreonMembership | null, now: Date): Promise<PatreonStatus> {
    const services = campaignId === undefined ? [] : servicesOf(membership, await tiers(), now);
    return { linked: true, subscribed: services.length > 0, services, membership };
  }

  /** The user's Patreon account, with the scopes it was given. */
  async function account(userId: string) {
    const [found] = await db
      .select({ id: accounts.id, scope: accounts.scope })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.providerId, PATREON)));
    return found;
  }

  return {
    async status(userId, { now = new Date(), force = false } = {}) {
      const linked = await account(userId);
      if (linked === undefined) return UNLINKED;
      let membership = await kept(userId);
      const due =
        force ||
        membership === null ||
        membership.failure === 'unreachable' ||
        now.getTime() - membership.askedAt.getTime() >= CHECK_EVERY_MS;
      if (campaignId !== undefined && due) {
        let pending = asking.get(userId);
        if (pending === undefined) {
          pending = ask(campaignId, userId, linked.id, linked.scope, membership, now).finally(() =>
            asking.delete(userId),
          );
          asking.set(userId, pending);
        }
        membership = await pending;
      }
      return statusOf(membership, now);
    },

    tiers,

    async fetchTiers(now = new Date()) {
      if (creator === undefined || campaignId === undefined) return 'unavailable';
      const url = patreonUrl(baseUrl, `/api/oauth2/v2/campaigns/${encodeURIComponent(campaignId)}`);
      url.searchParams.set('include', 'tiers');
      url.searchParams.set('fields[tier]', 'title,amount_cents,published');
      const list = (token: string) =>
        send(url, { headers: { authorization: `Bearer ${token}` } }).catch(() => undefined);
      const tokens = await creatorTokens(creator);
      let response = await list(tokens.access);
      // An expired token is refreshed, once.
      if (response?.status === 401) {
        const refreshed = await refreshCreator(creator, tokens.refresh);
        if (refreshed === undefined) return 'failed';
        response = await list(refreshed);
      }
      if (response?.ok !== true) return 'failed';
      const listed = readTiers(await response.json().catch(() => undefined));
      if (listed === undefined) return 'failed';
      await keepTiers(listed, now);
      return tiers();
    },

    async mapTier(tierId, services) {
      const [tier] = (await tiers()).filter(({ id }) => id === tierId);
      if (tier === undefined) return undefined;
      await db.transaction(async tx => {
        await tx.delete(patreonTierServices).where(eq(patreonTierServices.tierId, tierId));
        const chosen = [...new Set(services)];
        if (chosen.length > 0) {
          await tx.insert(patreonTierServices).values(chosen.map(serviceId => ({ tierId, serviceId })));
        }
      });
      return [...tier.services];
    },

    forget: userId => forgetPatreonOf(db, { providerId: PATREON, userId }),

    accountOf: async userId => (await account(userId))?.id,

    async kept(userId, now = new Date()) {
      if ((await account(userId)) === undefined) return UNLINKED;
      return statusOf(await kept(userId), now);
    },
  };
}
