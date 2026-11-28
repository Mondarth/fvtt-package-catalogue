import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { eq } from 'drizzle-orm';

import { accounts, users } from '../../../../src/lib/server/accounts/schema.js';
import {
  CHECK_EVERY_MS,
  CREATOR_TOKEN_SETTING,
  forgetPatreonOf,
  GRACE_MS,
  LEGACY_SERVICES_SETTING,
  patreonChecker,
  patreonUrl,
  readMembership,
  readTiers,
  servicesOf,
  subscribes,
} from '../../../../src/lib/server/subscriptions/patreon.js';
import {
  catalogueSettings,
  patreonMemberships,
  patreonTierServices,
  patreonTiers,
} from '../../../../src/lib/server/subscriptions/schema.js';
import { testDatabase } from '../../support/pglite.js';

import type {
  PatreonMembership,
  PatreonOptions,
  PatreonTier,
} from '../../../../src/lib/server/subscriptions/patreon.js';
import type { Database } from '../../../../src/lib/server/db/database.js';

const CAMPAIGN = 'c-123';
const SCOPE = 'identity identity[email] identity.memberships';
const T0 = new Date('2026-11-20T12:00:00Z');
const later = (ms: number) => new Date(T0.getTime() + ms);
const HOUR = 60 * 60 * 1000;

let db: Database;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await testDatabase());
  await db.insert(users).values([
    { id: 'ada', name: 'Ada', email: 'ada@example.test', handle: 'handle-ada' },
    { id: 'bob', name: 'Bob', email: 'bob@example.test', handle: 'handle-bob' },
  ]);
  await db.insert(accounts).values([
    { id: 'acc-ada', userId: 'ada', providerId: 'patreon', accountId: 'p-ada', scope: SCOPE },
    { id: 'acc-bob', userId: 'bob', providerId: 'github', accountId: 'g-bob' },
  ]);
});

afterEach(() => close());

/** The campaign's tiers, as kept: £3.00 gives Apps, £5.00 the Catalogue and AIDE, and £10.00, no longer offered, none. */
const TIERS = [
  { id: 't3', title: 'Supporter', amount: 300, published: true, services: ['apps'] },
  { id: 't5', title: 'Patron', amount: 500, published: true, services: ['aide', 'catalogue'] },
  { id: 't10', title: 'Founder', amount: 1000, published: false, services: [] },
];

/** Keeps the tiers, as listed and mapped. */
async function keepTiers() {
  await db
    .insert(patreonTiers)
    .values(TIERS.map(({ id, title, amount, published }) => ({ id, title, amount, published, fetchedAt: T0 })));
  await db
    .insert(patreonTierServices)
    .values(TIERS.flatMap(tier => tier.services.map(serviceId => ({ tierId: tier.id, serviceId }))));
}

/**
 * Patreon's identity endpoint's answer for a user, a member of the catalogue's campaign or not.
 *
 * @param member - Their membership's attributes, or none
 * @param campaign - The campaign it is of
 * @param tiers - The tiers they are entitled to
 * @returns The answer
 */
function identity(member: Record<string, unknown> | null, campaign = CAMPAIGN, tiers: string[] = ['t5']) {
  return {
    data: { id: 'p-ada', type: 'user', relationships: { memberships: { data: [{ id: 'm1', type: 'member' }] } } },
    included: [
      { id: 'other', type: 'member', attributes: { patron_status: 'active_patron' }, relationships: {} },
      ...(member === null
        ? []
        : [
            {
              id: 'm1',
              type: 'member',
              attributes: member,
              relationships: {
                campaign: { data: { id: campaign } },
                currently_entitled_tiers: { data: tiers.map(id => ({ id, type: 'tier' })) },
              },
            },
          ]),
      { id: campaign, type: 'campaign' },
    ],
  };
}

const ACTIVE = {
  patron_status: 'active_patron',
  currently_entitled_amount_cents: 500,
  next_charge_date: '2026-12-01T00:00:00.000+00:00',
};

/**
 * A checker, with Patreon answering each request in turn, and the tiers kept.
 *
 * @param answers - Patreon's answers, or errors to fail with
 * @param more - What else the checker is given
 * @returns The checker, what was fetched, and the token getter
 */
async function checker(answers: (Response | Error)[], more: Partial<PatreonOptions> = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>(() => {
    const next = answers.shift() ?? new Error('no more answers');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  });
  const accessToken = vi.fn<PatreonOptions['accessToken']>(() => Promise.resolve('p-token'));
  const patreon = patreonChecker({ db, campaignId: CAMPAIGN, accessToken, fetch, ...more });
  await keepTiers();
  return { patreon, fetch, accessToken };
}

const membership = async () => (await db.select().from(patreonMemberships))[0];

describe('patreonUrl', () => {
  it("is a path of Patreon's, at its address or a stand-in's, keeping the stand-in's own path", () => {
    expect(patreonUrl('https://www.patreon.com', '/oauth2/authorize').href).toBe(
      'https://www.patreon.com/oauth2/authorize',
    );
    expect(patreonUrl('http://localhost:5173/__dev/patreon/', '/api/oauth2/token').href).toBe(
      'http://localhost:5173/__dev/patreon/api/oauth2/token',
    );
  });
});

describe('readMembership', () => {
  it("reads the user's membership of the catalogue's campaign alone", () => {
    expect(readMembership(identity(ACTIVE), CAMPAIGN)).toEqual({
      patronStatus: 'active_patron',
      amount: 500,
      nextChargeAt: new Date('2026-12-01T00:00:00Z'),
      tierIds: ['t5'],
    });
  });

  it('is no membership for a user who is no member of it, or of another campaign alone', () => {
    const none = { patronStatus: null, amount: null, nextChargeAt: null, tierIds: [] };
    expect(readMembership(identity(null), CAMPAIGN)).toEqual(none);
    expect(readMembership(identity(ACTIVE, 'another'), CAMPAIGN)).toEqual(none);
    expect(readMembership({ data: {} }, CAMPAIGN)).toEqual(none);
  });

  it('leaves out what is not of its kind', () => {
    expect(
      readMembership(
        identity({ patron_status: 7, currently_entitled_amount_cents: 1.5, next_charge_date: 'soon' }),
        CAMPAIGN,
      ),
    ).toEqual({ patronStatus: null, amount: null, nextChargeAt: null, tierIds: ['t5'] });
    // A tier that is not one is left out.
    const odd = identity(ACTIVE);
    const [, member] = odd.included as { relationships?: Record<string, unknown> }[];
    if (member?.relationships !== undefined) member.relationships.currently_entitled_tiers = { data: [{ id: 7 }, {}] };
    expect(readMembership(odd, CAMPAIGN)?.tierIds).toEqual([]);
    expect(
      readMembership(
        { data: {}, included: [{ type: 'member', relationships: { campaign: { data: { id: CAMPAIGN } } } }] },
        CAMPAIGN,
      ),
    ).toEqual({
      patronStatus: null,
      amount: null,
      nextChargeAt: null,
      tierIds: [],
    });
  });

  it.each([null, 'text', {}, { data: {}, included: 'no' }])('is no answer for %j', answer => {
    expect(readMembership(answer, CAMPAIGN)).toBeUndefined();
  });
});

describe('subscribes', () => {
  const kept = (more: Partial<PatreonMembership> = {}): PatreonMembership => ({
    userId: 'ada',
    patronStatus: 'active_patron',
    amount: 500,
    nextChargeAt: null,
    checkedAt: T0,
    askedAt: T0,
    failure: null,
    tierIds: ['t5'],
    ...more,
  });

  it('is an active patron, and no one else', () => {
    expect(subscribes(kept(), T0)).toBe(true);
    expect(subscribes(kept({ patronStatus: 'declined_patron' }), T0)).toBe(false);
    expect(subscribes(kept({ patronStatus: null }), T0)).toBe(false);
  });

  it('is no one without an answer', () => {
    expect(subscribes(null, T0)).toBe(false);
    expect(subscribes(kept({ checkedAt: null }), T0)).toBe(false);
  });

  it('counts an answer for a day and the grace, and no longer', () => {
    expect(subscribes(kept({ failure: 'unreachable' }), later(CHECK_EVERY_MS + GRACE_MS))).toBe(true);
    expect(subscribes(kept({ failure: 'unreachable' }), later(CHECK_EVERY_MS + GRACE_MS + 1))).toBe(false);
  });

  it('is no one Patreon no longer lets the catalogue ask about', () => {
    expect(subscribes(kept({ failure: 'revoked' }), T0)).toBe(false);
    expect(subscribes(kept({ failure: 'scope' }), T0)).toBe(false);
  });

  describe('the services it gives', () => {
    const tiers = TIERS.map(tier => ({ ...tier, fetchedAt: T0 })) as PatreonTier[];

    it('are those its tiers are mapped to, each once, and none of a tier unmapped or unknown', () => {
      expect(servicesOf(kept(), tiers, T0)).toEqual(['aide', 'catalogue']);
      expect(servicesOf(kept({ tierIds: ['t3', 't5'] }), tiers, T0)).toEqual(['aide', 'apps', 'catalogue']);
      expect(servicesOf(kept({ tierIds: ['t10', 'gone'] }), tiers, T0)).toEqual([]);
    });

    it("are the lowest published tier's for a pledge of no tier that reaches it, and none for one that does not", () => {
      expect(servicesOf(kept({ tierIds: [], amount: 300 }), tiers, T0)).toEqual(['apps']);
      expect(servicesOf(kept({ tierIds: [], amount: 299 }), tiers, T0)).toEqual([]);
      expect(servicesOf(kept({ tierIds: [], amount: null }), tiers, T0)).toEqual([]);
      expect(servicesOf(kept({ tierIds: [] }), [], T0)).toEqual([]);
    });

    it('are none for a membership that does not count', () => {
      expect(servicesOf(kept({ patronStatus: 'former_patron' }), tiers, T0)).toEqual([]);
      expect(servicesOf(null, tiers, T0)).toEqual([]);
    });
  });
});

describe('the checker', () => {
  it('says a user without Patreon linked is not subscribed by it, without asking', async () => {
    const { patreon, fetch } = await checker([]);
    const unlinked = { linked: false, subscribed: false, services: [], membership: null };
    expect(await patreon.status('bob', { now: T0 })).toEqual(unlinked);
    expect(await patreon.kept('bob')).toEqual(unlinked);
    expect(await patreon.accountOf('bob')).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("asks Patreon with the user's token, keeps its answer, and gives a patron what their tier gives", async () => {
    const { patreon, fetch, accessToken } = await checker([Response.json(identity(ACTIVE))]);
    const status = await patreon.status('ada', { now: T0 });

    expect(status).toMatchObject({ linked: true, subscribed: true, services: ['aide', 'catalogue'] });
    expect(accessToken).toHaveBeenCalledWith('ada', 'acc-ada');
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe(
      'https://www.patreon.com/api/oauth2/v2/identity?include=memberships.campaign%2Cmemberships.currently_entitled_tiers&fields%5Bmember%5D=patron_status%2Ccurrently_entitled_amount_cents%2Cnext_charge_date',
    );
    expect(init).toEqual({ headers: { authorization: 'Bearer p-token' } });
    expect(await membership()).toMatchObject({
      patronStatus: 'active_patron',
      amount: 500,
      checkedAt: T0,
      askedAt: T0,
      failure: null,
      tierIds: ['t5'],
    });
    expect(await patreon.accountOf('ada')).toBe('acc-ada');
  });

  it('keeps the answer a day, then asks again; and asks at once when asked to', async () => {
    const { patreon, fetch } = await checker([
      Response.json(identity(ACTIVE)),
      Response.json(identity({ ...ACTIVE, patron_status: 'former_patron' })),
      Response.json(identity(ACTIVE)),
    ]);
    await patreon.status('ada', { now: T0 });
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS - 1) })).subscribed).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS) })).subscribed).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS + 1), force: true })).subscribed).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("applies a tier's services as they change, at once, to what Patreon last said", async () => {
    const { patreon } = await checker([Response.json(identity(ACTIVE))]);
    await patreon.status('ada', { now: T0 });
    expect(await patreon.mapTier('t5', ['aide', 'aide'])).toEqual(['aide', 'catalogue']);
    expect((await patreon.status('ada', { now: T0 })).services).toEqual(['aide']);
    expect(await patreon.mapTier('t5', [])).toEqual(['aide']);
    expect(await patreon.kept('ada', T0)).toMatchObject({ subscribed: false, services: [] });
    expect(await patreon.mapTier('nowhere', ['apps'])).toBeUndefined();
  });

  it('keeps counting the last answer while Patreon cannot be asked, asking each time, then stops', async () => {
    const { patreon, fetch } = await checker([
      Response.json(identity(ACTIVE)),
      new TypeError('fetch failed'),
      new Response('', { status: 503 }),
      new TypeError('fetch failed'),
    ]);
    await patreon.status('ada', { now: T0 });
    const outage = later(CHECK_EVERY_MS + HOUR);
    expect((await patreon.status('ada', { now: outage })).subscribed).toBe(true);
    expect(await membership()).toMatchObject({
      failure: 'unreachable',
      checkedAt: T0,
      askedAt: outage,
      amount: 500,
      tierIds: ['t5'],
    });
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS + 2 * HOUR) })).subscribed).toBe(true);
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS + GRACE_MS + 1) })).subscribed).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('is not subscribed by a first asking that fails', async () => {
    const { patreon } = await checker([new TypeError('fetch failed')]);
    expect(await patreon.status('ada', { now: T0 })).toMatchObject({ linked: true, subscribed: false });
    expect(await membership()).toMatchObject({ checkedAt: null, failure: 'unreachable' });
  });

  it.each([
    ['a token Patreon no longer takes', new Response('', { status: 401 }), 'revoked'],
    ['a token that may not read memberships', new Response('', { status: 403 }), 'scope'],
  ])('stops counting the last answer at once for %s', async (_why, answer, failure) => {
    const { patreon } = await checker([Response.json(identity(ACTIVE)), answer]);
    await patreon.status('ada', { now: T0 });
    expect((await patreon.status('ada', { now: later(1), force: true })).subscribed).toBe(false);
    expect(await membership()).toMatchObject({ failure });
  });

  it('does not ask with a token given before the catalogue asked for memberships', async () => {
    await db.update(accounts).set({ scope: 'identity identity[email]' }).where(eq(accounts.id, 'acc-ada'));
    const { patreon, fetch, accessToken } = await checker([]);
    expect((await patreon.status('ada', { now: T0 })).subscribed).toBe(false);
    expect(await membership()).toMatchObject({ failure: 'scope' });
    expect(accessToken).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    await db.update(accounts).set({ scope: null }).where(eq(accounts.id, 'acc-ada'));
    expect((await patreon.status('ada', { now: later(CHECK_EVERY_MS) })).membership?.failure).toBe('scope');
  });

  it('counts a token that cannot be had as Patreon not answering', async () => {
    const { patreon } = await checker([], {
      accessToken: () => Promise.reject(new Error('refresh failed')),
    });
    await patreon.status('ada', { now: T0 });
    expect(await membership()).toMatchObject({ failure: 'unreachable' });
  });

  it('counts an answer that is not the endpoint’s as Patreon not answering', async () => {
    const { patreon } = await checker([new Response('<html>'), Response.json({ nothing: true })]);
    await patreon.status('ada', { now: T0 });
    expect(await membership()).toMatchObject({ failure: 'unreachable' });
    await patreon.status('ada', { now: T0, force: true });
    expect(await membership()).toMatchObject({ failure: 'unreachable' });
  });

  it('asks Patreon once for requests at once', async () => {
    const { patreon, fetch } = await checker([Response.json(identity(ACTIVE))]);
    const both = await Promise.all([patreon.status('ada', { now: T0 }), patreon.status('ada', { now: T0 })]);
    expect(both.map(status => status.subscribed)).toEqual([true, true]);
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('asks nothing, and subscribes no one, without a campaign', async () => {
    const { patreon, fetch } = await checker([], { campaignId: undefined });
    expect(await patreon.status('ada', { now: T0 })).toEqual({
      linked: true,
      subscribed: false,
      services: [],
      membership: null,
    });
    expect(fetch).not.toHaveBeenCalled();
    expect((await patreon.kept('ada')).subscribed).toBe(false);
  });

  it('asks the address it is given, and reads the time now by default', async () => {
    const { patreon, fetch } = await checker([Response.json(identity(ACTIVE))], { baseUrl: 'http://stand-in.test' });
    expect((await patreon.status('ada')).linked).toBe(true);
    const [asked] = fetch.mock.calls[0] ?? [];
    expect(asked instanceof URL ? asked.href : asked).toMatch(/^http:\/\/stand-in\.test\/api\/oauth2\/v2\/identity/);
    expect((await patreon.kept('ada')).subscribed).toBe(true);
  });

  it('forgets what Patreon said of a user, and only of a Patreon account', async () => {
    const { patreon } = await checker([Response.json(identity(ACTIVE))]);
    await patreon.status('ada', { now: T0 });
    await forgetPatreonOf(db, { providerId: 'github', userId: 'ada' });
    expect(await membership()).toBeDefined();
    await patreon.forget('ada');
    expect(await membership()).toBeUndefined();
  });

  it('uses the global fetch by default', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json(identity(ACTIVE))));
    vi.stubGlobal('fetch', fetch);
    const patreon = patreonChecker({ db, campaignId: CAMPAIGN, accessToken: () => Promise.resolve('t') });
    await patreon.status('ada', { now: T0 });
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe('readTiers', () => {
  it("reads the campaign's tiers, leaving out what is not one, and naming one of no title by its id", () => {
    expect(
      readTiers({
        data: { id: CAMPAIGN, type: 'campaign' },
        included: [
          { id: 't3', type: 'tier', attributes: { title: 'Supporter', amount_cents: 300, published: true } },
          { id: 't0', type: 'tier', attributes: { amount_cents: 0 } },
          { id: 'odd', type: 'tier', attributes: { title: 'Odd', amount_cents: 2.5 } },
          { id: 7, type: 'tier', attributes: { amount_cents: 100 } },
          { id: 'g1', type: 'goal', attributes: { amount_cents: 100 } },
          { type: 'tier' },
        ],
      }),
    ).toEqual([
      { id: 't3', title: 'Supporter', amount: 300, published: true },
      { id: 't0', title: 't0', amount: 0, published: false },
    ]);
    expect(readTiers({ data: {} })).toEqual([]);
  });

  it.each([null, 'text', {}, { data: {}, included: 'no' }])('is no answer for %j', answer => {
    expect(readTiers(answer)).toBeUndefined();
  });
});

describe("listing the campaign's tiers", () => {
  const CREATOR = { accessToken: 'c-old', refreshToken: 'r-old', clientId: 'client', clientSecret: 'secret' };
  const listing = (tiers: { id: string; amount: number; published?: boolean }[]) =>
    Response.json({
      data: { id: CAMPAIGN, type: 'campaign' },
      included: tiers.map(({ id, amount, published = true }) => ({
        id,
        type: 'tier',
        attributes: { title: `Tier ${id}`, amount_cents: amount, published },
      })),
    });
  const refreshed = (access: string, refresh: string) =>
    Response.json({ access_token: access, refresh_token: refresh });

  /** Sets what the least pledge gave, as the migrations left it. */
  const legacy = (value: unknown) =>
    db
      .insert(catalogueSettings)
      .values({ key: LEGACY_SERVICES_SETTING, value, updatedBy: 'migration' })
      .onConflictDoUpdate({ target: catalogueSettings.key, set: { value } });

  /** A checker with the creator's tokens, Patreon answering each request in turn. */
  function creatorChecker(answers: (Response | Error)[], more: Partial<PatreonOptions> = {}) {
    const fetch = vi.fn<typeof globalThis.fetch>(() => {
      const next = answers.shift() ?? new Error('no more answers');
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    });
    const patreon = patreonChecker({
      db,
      campaignId: CAMPAIGN,
      accessToken: () => Promise.resolve('p-token'),
      fetch,
      creator: CREATOR,
      ...more,
    });
    return { patreon, fetch };
  }
  const authOf = (init: RequestInit | undefined) =>
    (init?.headers as Record<string, string> | undefined)?.authorization;

  it('is unavailable without the creator, or the campaign', async () => {
    expect(await creatorChecker([], { creator: undefined }).patreon.fetchTiers(T0)).toBe('unavailable');
    expect(await creatorChecker([], { campaignId: undefined }).patreon.fetchTiers(T0)).toBe('unavailable');
  });

  it('lists them with the creator, keeps them, the cheapest first, and forgets one gone, with what it gave', async () => {
    await keepTiers();
    const { patreon, fetch } = creatorChecker([
      listing([
        { id: 't5', amount: 500 },
        { id: 't2', amount: 200 },
      ]),
    ]);
    const tiers = await patreon.fetchTiers(T0);
    expect(tiers).toEqual([
      { id: 't2', title: 'Tier t2', amount: 200, published: true, fetchedAt: T0, services: [] },
      { id: 't5', title: 'Tier t5', amount: 500, published: true, fetchedAt: T0, services: ['aide', 'catalogue'] },
    ]);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe(
      `https://www.patreon.com/api/oauth2/v2/campaigns/${CAMPAIGN}?include=tiers&fields%5Btier%5D=title%2Camount_cents%2Cpublished`,
    );
    expect(authOf(init)).toBe('Bearer c-old');
    expect((await db.select().from(patreonTierServices)).map(({ tierId }) => tierId)).toEqual(['t5', 't5']);
    // None listed: all are forgotten.
    const none = creatorChecker([listing([])]);
    expect(await none.patreon.fetchTiers(T0)).toEqual([]);
  });

  it("gives the lowest published tier the least pledge's services, once, where none is mapped yet", async () => {
    await legacy(['apps']);
    const { patreon } = creatorChecker([
      listing([
        { id: 't1', amount: 100, published: false },
        { id: 't5', amount: 500 },
        { id: 't3', amount: 300 },
      ]),
    ]);
    const tiers = await patreon.fetchTiers(T0);
    expect(tiers !== 'failed' && tiers !== 'unavailable' && tiers.map(({ id, services }) => [id, services])).toEqual([
      ['t1', []],
      ['t3', ['apps']],
      ['t5', []],
    ]);
    expect(await db.select().from(catalogueSettings).where(eq(catalogueSettings.key, LEGACY_SERVICES_SETTING))).toEqual(
      [],
    );
  });

  it('leaves what is mapped, forgetting what the least pledge gave, or keeps it while no tier is offered', async () => {
    await keepTiers();
    await legacy(['aide']);
    const unoffered = creatorChecker([listing([{ id: 't10', amount: 1000, published: false }])]);
    await unoffered.patreon.fetchTiers(T0);
    expect(
      await db.select().from(catalogueSettings).where(eq(catalogueSettings.key, LEGACY_SERVICES_SETTING)),
    ).toHaveLength(1);
    await db.delete(patreonTiers);
    await keepTiers();
    const { patreon } = creatorChecker([listing([{ id: 't3', amount: 300 }])]);
    await patreon.fetchTiers(T0);
    expect(await db.select().from(patreonTierServices)).toEqual([{ tierId: 't3', serviceId: 'apps' }]);
    expect(await db.select().from(catalogueSettings).where(eq(catalogueSettings.key, LEGACY_SERVICES_SETTING))).toEqual(
      [],
    );
  });

  it('takes what the least pledge gave as nothing, where it is not a list of services', async () => {
    await legacy([7]);
    const { patreon } = creatorChecker([listing([{ id: 't3', amount: 300 }])]);
    await patreon.fetchTiers(T0);
    expect(await db.select().from(patreonTierServices)).toEqual([]);
    await legacy('apps');
    await creatorChecker([listing([{ id: 't3', amount: 300 }])]).patreon.fetchTiers(T0);
    expect(await db.select().from(patreonTierServices)).toEqual([]);
  });

  it("refreshes an expired token once, keeps Patreon's new tokens, and uses them until the environment's change", async () => {
    const { patreon, fetch } = creatorChecker([
      new Response('', { status: 401 }),
      refreshed('c-new', 'r-new'),
      listing([{ id: 't3', amount: 300 }]),
      listing([{ id: 't3', amount: 300 }]),
    ]);
    expect(await patreon.fetchTiers(T0)).toHaveLength(1);
    const [, refresh] = fetch.mock.calls[1] ?? [];
    expect(refresh?.method).toBe('POST');
    expect(Object.fromEntries(new URLSearchParams(refresh?.body as URLSearchParams))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'r-old',
      client_id: 'client',
      client_secret: 'secret',
    });
    expect(authOf(fetch.mock.calls[2]?.[1])).toBe('Bearer c-new');
    const [kept] = await db.select().from(catalogueSettings).where(eq(catalogueSettings.key, CREATOR_TOKEN_SETTING));
    expect(kept?.value).toEqual({ seed: 'c-old', access: 'c-new', refresh: 'r-new' });
    await patreon.fetchTiers(T0);
    expect(authOf(fetch.mock.calls[3]?.[1])).toBe('Bearer c-new');

    // New tokens set in the environment are taken over those kept from the old.
    const fresh = creatorChecker([listing([])], { creator: { ...CREATOR, accessToken: 'c-set' } });
    await fresh.patreon.fetchTiers(T0);
    expect(authOf(fresh.fetch.mock.calls[0]?.[1])).toBe('Bearer c-set');
    // Patreon's new tokens are kept again, over those of before.
    const again = creatorChecker([new Response('', { status: 401 }), refreshed('c-2', 'r-2'), listing([])], {
      creator: { ...CREATOR, accessToken: 'c-set' },
    });
    await again.patreon.fetchTiers(T0);
    const [rekept] = await db.select().from(catalogueSettings).where(eq(catalogueSettings.key, CREATOR_TOKEN_SETTING));
    expect(rekept?.value).toEqual({ seed: 'c-set', access: 'c-2', refresh: 'r-2' });
  });

  it.each([
    ['a refresh refused', [new Response('', { status: 401 }), new Response('', { status: 400 })]],
    ['a refresh not answered', [new Response('', { status: 401 }), new TypeError('fetch failed')]],
    ['a refresh with no tokens', [new Response('', { status: 401 }), Response.json({ access_token: 'only' })]],
    ['a refresh not JSON', [new Response('', { status: 401 }), new Response('<html>')]],
    [
      'a refreshed token refused again',
      [new Response('', { status: 401 }), refreshed('c', 'r'), new Response('', { status: 401 })],
    ],
    ['Patreon not answering', [new TypeError('fetch failed')]],
    ['Patreon failing', [new Response('', { status: 500 })]],
    ['an answer not the endpoint’s', [Response.json({ nothing: true })]],
    ['an answer not JSON', [new Response('<html>')]],
  ])('fails for %s, keeping the tiers as they were', async (_why, answers) => {
    await keepTiers();
    const { patreon } = creatorChecker(answers);
    expect(await patreon.fetchTiers(T0)).toBe('failed');
    expect(await patreon.tiers()).toHaveLength(3);
  });

  it('reads tokens kept that are not ones as none', async () => {
    await db
      .insert(catalogueSettings)
      .values({ key: CREATOR_TOKEN_SETTING, value: { seed: 'c-old', access: 7 }, updatedBy: 'patreon' });
    const { patreon, fetch } = creatorChecker([listing([])]);
    await patreon.fetchTiers();
    expect(authOf(fetch.mock.calls[0]?.[1])).toBe('Bearer c-old');
  });
});
