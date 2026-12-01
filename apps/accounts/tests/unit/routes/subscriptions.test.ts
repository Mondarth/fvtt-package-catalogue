import { isActionFailure, isHttpError, isRedirect } from '@sveltejs/kit';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { actions as offerActions, load as offersLoad } from '../../../src/routes/admin/subscriptions/+page.server.js';
import { actions as userActions } from '../../../src/routes/admin/users/[id]/+page.server.js';
import { load as subscriptionLoad } from '../../../src/routes/subscription/+page.server.js';
import { fakeEvent, noIdentities } from '../support/event.js';

import type { AuditStore } from '../../../src/lib/server/accounts/audit.js';
import type { AccountsStore } from '../../../src/lib/server/accounts/store.js';
import type { StripeGateway } from '../../../src/lib/server/subscriptions/stripe.js';
import type { Service } from '../../../src/lib/server/subscriptions/services.js';
import type { Credit, Offer, SubscriptionStore } from '../../../src/lib/server/subscriptions/store.js';

const USER = { id: 'u1', handle: 'amber-fox-oak-01' };
const ADMIN = { id: 'admin', handle: 'admin-handle' };
const BEFORE = new Date('2026-12-01T00:00:00Z');
const AFTER = new Date('2027-12-01T00:00:00Z');

const aCredit = (more: Partial<Credit> = {}): Credit => ({
  id: 'c1',
  userId: 'u1',
  source: 'grant',
  provider: null,
  method: null,
  externalRef: null,
  providerAccount: null,
  offerId: null,
  amountPaid: null,
  currencyPaid: null,
  refundedAmount: 0,
  refundedAt: null,
  refundRequestedAt: null,
  refundReason: null,
  refundReasonText: null,
  disputed: null,
  disputedAt: null,
  months: 12,
  days: 0,
  startsAt: BEFORE,
  endsAt: AFTER,
  grantedBy: 'admin',
  note: 'secret note',
  createdAt: BEFORE,
  ...more,
});

/** The services the accounts begin with, and one retired, as the store gives them. */
const SERVICES = [
  ['mondarth', 'Mondarth', null, null],
  ['apps', 'Apps', 'mondarth', null],
  ['catalogue', 'Catalogue', 'apps', null],
  ['aide', 'AIDE', 'apps', null],
  ['old', 'Old', 'apps', BEFORE],
].map(([id, name, parentId, retiredAt]) => ({ id, name, parentId, retiredAt, offers: 0 })) as unknown as Service[];

const offer = (more: Partial<Offer> = {}): Offer => ({
  id: 'o1',
  name: '12 months',
  services: ['catalogue'],
  months: 12,
  days: 0,
  prices: { GBP: 3000 },
  providers: [],
  providerRefs: {},
  availableFrom: null,
  availableUntil: null,
  retiredAt: null,
  introductory: false,
  createdBy: 'admin',
  createdAt: BEFORE,
  ...more,
});

/** What a load or action threw, which SvelteKit's redirect and error are. */
async function thrown(run: () => unknown): Promise<unknown> {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error('Nothing was thrown');
}

type SubscriptionEvent = Parameters<typeof subscriptionLoad>[0];
type OffersEvent = Parameters<typeof offersLoad>[0];
type OfferEvent = Parameters<NonNullable<(typeof offerActions)['create']>>[0];
type UserEvent = Parameters<NonNullable<(typeof userActions)['grant']>>[0];

describe('the subscription page', () => {
  it('gives the user their subscription, its time without admins’ notes, and the offers on sale', async () => {
    // The day before its time starts, so the preview's refund is all of it: on the real clock, the test would change
    // with the date (it began failing on the day itself).
    vi.useFakeTimers({ now: new Date('2026-11-30T12:00:00Z'), toFake: ['Date'] });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const result = await subscriptionLoad(
      fakeEvent<SubscriptionEvent>({
        locals: {
          user: USER as never,
          isAdmin: false,
          subscriptions: {
            history: () =>
              Promise.resolve(
                [aCredit(), aCredit({ id: 'c2', source: 'payment', amountPaid: 3600, currencyPaid: 'GBP' })].map(
                  credit => ({ ...credit, spans: [{ service: 'catalogue', startsAt: BEFORE, endsAt: AFTER }] }),
                ),
              ),
            access: () => Promise.resolve({ catalogue: AFTER }),
            services: () => Promise.resolve(SERVICES),
            activeOffers: () => Promise.resolve([offer()]),
            processingCheckouts: () => Promise.resolve([]),
          } as unknown as SubscriptionStore,
        },
      }),
    );
    expect(result).toEqual({
      access: { catalogue: AFTER },
      services: SERVICES.map(({ id, name, parentId }) => ({ id, name, parentId })),
      admin: false,
      history: [
        {
          id: 'c1',
          source: 'grant',
          startsAt: BEFORE,
          endsAt: AFTER,
          spans: [{ service: 'catalogue', startsAt: BEFORE, endsAt: AFTER }],
          months: 12,
          days: 0,
          purchasedAt: BEFORE,
          paid: null,
          refund: null,
          preview: null,
        },
        {
          id: 'c2',
          source: 'payment',
          startsAt: BEFORE,
          endsAt: AFTER,
          spans: [{ service: 'catalogue', startsAt: BEFORE, endsAt: AFTER }],
          months: 12,
          days: 0,
          purchasedAt: BEFORE,
          paid: { amount: 3600, currency: 'GBP' },
          refund: 'refundable',
          // What cancelling it would do, for the buyer to confirm: no Stripe here, so an admin's to make.
          preview: expect.objectContaining({
            paid: 3600,
            currency: 'GBP',
            atOnce: false,
            endsSubscription: false,
          }) as unknown,
        },
      ],
      offers: [
        {
          id: 'o1',
          name: '12 months',
          services: ['catalogue'],
          months: 12,
          days: 0,
          prices: { GBP: 3000 },
          stripePrice: null,
        },
      ],
      canBuy: false,
      introductory: [],
      purchasesRefused: false,
      claimed: false,
      disputing: false,
      processing: 0,
      checkout: null,
      patreon: null,
      patreonDone: null,
      patreonError: null,
      refundDone: null,
    });
  });

  it('is the sign-in page for anyone not signed in', async () => {
    const error = await thrown(() => subscriptionLoad(fakeEvent<SubscriptionEvent>({ locals: { user: null } })));
    expect(isRedirect(error) && error.location).toBe('/');
  });
});

describe("the offers page's refunds asked for", () => {
  it('lists each, its buyer, what was paid, the refund owed now, and where to make it', async () => {
    const result = await offersLoad(
      fakeEvent<OffersEvent>({
        url: 'http://catalogue.test/admin/subscriptions',
        locals: {
          subscriptions: {
            offers: () => Promise.resolve([]),
            services: () => Promise.resolve([]),
            openDisputes: () => Promise.resolve([]),
            refundRequests: () =>
              Promise.resolve([
                {
                  credit: aCredit({
                    source: 'payment',
                    provider: 'stripe',
                    externalRef: 'pi_1',
                    providerAccount: 'test',
                    amountPaid: 3600,
                    currencyPaid: 'GBP',
                    refundRequestedAt: AFTER,
                    startsAt: new Date(Date.now() + 1000 * 24 * 60 * 60 * 1000),
                  }),
                  handle: USER.handle,
                },
                { credit: aCredit({ id: 'c2' }), handle: USER.handle },
              ]),
          } as unknown as SubscriptionStore,
        },
      }),
    );
    expect(result?.refundRequests).toMatchObject([
      {
        creditId: 'c1',
        userId: 'u1',
        handle: USER.handle,
        requestedAt: AFTER,
        paid: { amount: 3600, currency: 'GBP' },
        suggested: { amount: 3600 },
        dashboard: 'https://dashboard.stripe.com/test/payments/pi_1',
      },
      { creditId: 'c2', paid: null, suggested: null, dashboard: null },
    ]);
  });
});

describe("the offers page's outstanding disputes", () => {
  it('lists each, its buyer, when it opened, what was paid, and where to answer it', async () => {
    const result = await offersLoad(
      fakeEvent<OffersEvent>({
        url: 'http://catalogue.test/admin/subscriptions',
        locals: {
          subscriptions: {
            offers: () => Promise.resolve([]),
            services: () => Promise.resolve([]),
            refundRequests: () => Promise.resolve([]),
            openDisputes: () =>
              Promise.resolve([
                {
                  credit: aCredit({
                    source: 'payment',
                    provider: 'stripe',
                    externalRef: 'pi_1',
                    providerAccount: 'live',
                    amountPaid: 3600,
                    currencyPaid: 'GBP',
                    disputed: 'open',
                    disputedAt: AFTER,
                  }),
                  handle: USER.handle,
                },
                { credit: aCredit({ id: 'c2', disputed: 'open' }), handle: USER.handle },
              ]),
          } as unknown as SubscriptionStore,
        },
      }),
    );
    expect(result?.disputes).toEqual([
      {
        creditId: 'c1',
        userId: 'u1',
        handle: USER.handle,
        openedAt: AFTER,
        purchasedAt: BEFORE,
        startsAt: BEFORE,
        endsAt: AFTER,
        paid: { amount: 3600, currency: 'GBP' },
        dashboard: 'https://dashboard.stripe.com/payments/pi_1',
      },
      expect.objectContaining({ creditId: 'c2', openedAt: null, paid: null, dashboard: null }),
    ]);
  });
});

describe("a user's admin page's purchases", () => {
  const record = vi.fn<AuditStore['record']>(() => Promise.resolve());
  const REFUSED = new Date('2026-11-20T00:00:00Z');

  function allow(found = true, refusedAt: Date | null = REFUSED) {
    const identities = noIdentities({ purchasesRefusedAt: refusedAt });
    const run = userActions.allowPurchases;
    if (run === undefined) throw new Error('No allowPurchases action');
    const result = run(
      fakeEvent<UserEvent>({
        url: 'http://catalogue.test/admin/users/u1?/allowPurchases',
        method: 'POST',
        params: { id: 'u1' },
        locals: {
          user: ADMIN as never,
          accounts: { userDetail: () => Promise.resolve(found ? { id: 'u1' } : undefined) } as unknown as AccountsStore,
          audit: { record } as unknown as AuditStore,
          identities,
        },
      }),
    );
    return { identities, result };
  }

  it('allows purchases again, refused after a dispute lost, recording who did, and when they were refused', async () => {
    const { identities, result } = allow();
    const error = await thrown(() => result);
    expect(isRedirect(error) && error.location).toBe('/admin/users/u1?done=allowPurchases');
    expect(identities.allowPurchases).toHaveBeenCalledWith('u1');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'admin',
        action: 'purchases.allow',
        subjectId: 'u1',
        before: { purchasesRefusedAt: REFUSED.toISOString() },
        after: { purchasesRefusedAt: null },
      }),
    );
  });

  it('allows them for one not refused, changing nothing', async () => {
    const { result } = allow(true, null);
    await thrown(() => result);
    expect(record).toHaveBeenLastCalledWith(expect.objectContaining({ before: { purchasesRefusedAt: null } }));
  });

  it('is not found for a user there is not', async () => {
    const { identities, result } = allow(false);
    expect(isHttpError(await thrown(() => result), 404)).toBe(true);
    expect(identities.allowPurchases).not.toHaveBeenCalled();
  });
});

describe("a user's admin page's subscription actions", () => {
  const record = vi.fn<AuditStore['record']>(() => Promise.resolve());

  function act(
    action: 'grant' | 'setEnd' | 'revoke',
    form: Record<string, string> | string[][],
    store: Partial<SubscriptionStore>,
    found = true,
  ) {
    const run = userActions[action];
    if (run === undefined) throw new Error(`No ${action} action`);
    return run(
      fakeEvent<UserEvent>({
        url: `http://catalogue.test/admin/users/u1?/${action}`,
        method: 'POST',
        params: { id: 'u1' },
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form).toString(),
        locals: {
          user: ADMIN as never,
          accounts: {
            userDetail: () => Promise.resolve(found ? { id: 'u1' } : undefined),
          } as unknown as AccountsStore,
          subscriptions: {
            access: () => Promise.resolve({ catalogue: BEFORE }),
            services: () => Promise.resolve(SERVICES),
            ...store,
          } as SubscriptionStore,
          audit: { record } as unknown as AuditStore,
        },
      }),
    );
  }

  it('grants time on the services chosen, recording when access to each ended and ends', async () => {
    const credit = vi.fn<SubscriptionStore['credit']>(() => Promise.resolve('duplicate'));
    // Before the grant, and after it.
    const access = vi
      .fn<SubscriptionStore['access']>()
      .mockResolvedValueOnce({ catalogue: BEFORE })
      .mockResolvedValueOnce({ catalogue: AFTER, aide: AFTER });
    const form = [
      ['service', 'catalogue'],
      ['service', 'aide'],
      ['months', '12'],
      ['days', ''],
      ['note', ' Goodwill '],
    ];
    const error = await thrown(() => act('grant', form, { credit, access }));
    expect(isRedirect(error) && error.location).toBe('/admin/users/u1?done=grant');
    expect(credit).toHaveBeenCalledWith({
      userId: 'u1',
      services: ['catalogue', 'aide'],
      source: 'grant',
      months: 12,
      days: 0,
      grantedBy: 'admin',
      note: 'Goodwill',
    });
    expect(record).toHaveBeenLastCalledWith({
      actorId: 'admin',
      action: 'subscription.grant',
      subjectId: 'u1',
      before: { access: { catalogue: BEFORE.toISOString(), aide: null } },
      after: { access: { catalogue: AFTER.toISOString(), aide: AFTER.toISOString() }, note: 'Goodwill' },
      requestId: 'request-1',
    });
  });

  it('refuses no service, one there is not, or one retired; a period there is not, or a note too long', async () => {
    const credit = vi.fn<SubscriptionStore['credit']>();
    for (const services of [[], ['nowhere'], ['old'], ['catalogue', 'old']]) {
      const form = [...services.map(service => ['service', service]), ['months', '1']];
      expect(await act('grant', form, { credit })).toMatchObject({ status: 400, data: { problem: 'services' } });
    }
    const one = [['service', 'catalogue']];
    expect(await act('grant', [...one, ['months', '0'], ['days', '0']], { credit })).toMatchObject({
      status: 400,
      // What was chosen is kept, for the form.
      data: { problem: 'period', services: ['catalogue'] },
    });
    expect(await act('grant', [...one, ['months', 'x'], ['days', '1']], { credit })).toMatchObject({
      data: { problem: 'period' },
    });
    expect(await act('grant', [...one, ['months', '1'], ['note', 'x'.repeat(201)]], { credit })).toMatchObject({
      data: { problem: 'note' },
    });
    expect(credit).not.toHaveBeenCalled();
  });

  it("sets the end of a service's access, at the start of the day given, and records it", async () => {
    const setEnd = vi.fn<SubscriptionStore['setEnd']>(() => Promise.resolve({ before: BEFORE, after: AFTER }));
    const error = await thrown(() => act('setEnd', { service: 'aide', end: '2027-12-01', note: '' }, { setEnd }));
    expect(isRedirect(error) && error.location).toBe('/admin/users/u1?done=setEnd');
    expect(setEnd).toHaveBeenCalledWith('u1', 'aide', AFTER, 'admin', null);
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'subscription.set-end',
        before: { access: { aide: BEFORE.toISOString() } },
        after: { access: { aide: AFTER.toISOString() } },
      }),
    );
  });

  it('refuses an end that is not a day, or no service', async () => {
    const setEnd = vi.fn<SubscriptionStore['setEnd']>();
    for (const end of ['', 'soon', '2027-13-45']) {
      const result = await act('setEnd', { service: 'catalogue', end }, { setEnd });
      expect(isActionFailure(result) && result.data).toMatchObject({ problem: 'date' });
    }
    const result = await act('setEnd', { end: '2027-01-01' }, { setEnd });
    expect(isActionFailure(result) && result.data).toMatchObject({ problem: 'service' });
    expect(setEnd).not.toHaveBeenCalled();
  });

  it("ends a service's access now, recording it as revoked", async () => {
    const setEnd = vi.fn<SubscriptionStore['setEnd']>(() => Promise.resolve({ before: AFTER, after: null }));
    const error = await thrown(() => act('revoke', { service: 'catalogue' }, { setEnd }));
    expect(isRedirect(error) && error.location).toBe('/admin/users/u1?done=revoke');
    expect(setEnd.mock.calls[0]?.slice(0, 2)).toEqual(['u1', 'catalogue']);
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ action: 'subscription.revoke', after: { access: { catalogue: null } } }),
    );
    const refused = await act('revoke', {}, { setEnd });
    expect(isActionFailure(refused) && refused.data).toMatchObject({ problem: 'service' });
  });

  it.each(['grant', 'setEnd', 'revoke'] as const)('%s is not found for a user there is not', async action => {
    const error = await thrown(() => act(action, { service: 'catalogue', months: '1', end: '2027-01-01' }, {}, false));
    expect(error).toMatchObject({ status: 404 });
  });
});

describe('the offers page', () => {
  const record = vi.fn<AuditStore['record']>(() => Promise.resolve());

  it('lists the offers, and says what was done', async () => {
    const offers = vi.fn(() => Promise.resolve([offer()]));
    const result = await offersLoad(
      fakeEvent<OffersEvent>({
        url: 'http://catalogue.test/admin/subscriptions?done=create',
        locals: {
          subscriptions: {
            offers,
            services: () => Promise.resolve(SERVICES),
            refundRequests: () => Promise.resolve([]),
            openDisputes: () => Promise.resolve([]),
          } as unknown as SubscriptionStore,
        },
      }),
    );
    expect(result).toEqual({
      offers: [offer()],
      services: [
        { id: 'mondarth', name: 'Mondarth', parentId: null, retired: false },
        { id: 'apps', name: 'Apps', parentId: 'mondarth', retired: false },
        { id: 'catalogue', name: 'Catalogue', parentId: 'apps', retired: false },
        { id: 'aide', name: 'AIDE', parentId: 'apps', retired: false },
        { id: 'old', name: 'Old', parentId: 'apps', retired: true },
      ],
      refundRequests: [],
      disputes: [],
      stripeCurrency: null,
      patreonMinimum: undefined,
      done: 'create',
    });
  });

  function act(
    action: 'create' | 'retire',
    form: Record<string, string>,
    store: Partial<SubscriptionStore>,
    stripe?: StripeGateway,
  ) {
    const run = offerActions[action];
    // The services an offer adds time to, as the form's `service` fields; none where it gives `service` empty.
    const fields = Object.entries(form).flatMap(([key, value]) =>
      key === 'service'
        ? value
            .split(',')
            .filter(Boolean)
            .map(service => ['service', service])
        : [[key, value]],
    );
    if (run === undefined) throw new Error(`No ${action} action`);
    return run(
      fakeEvent<OfferEvent>({
        url: `http://catalogue.test/admin/subscriptions?/${action}`,
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields).toString(),
        locals: {
          user: ADMIN as never,
          subscriptions: { services: () => Promise.resolve(SERVICES), ...store } as SubscriptionStore,
          audit: { record } as unknown as AuditStore,
          stripe,
        },
      }),
    );
  }

  const valid = {
    name: ' 12 months ',
    service: 'catalogue,aide',
    months: '12',
    days: '',
    prices: 'GBP 30.00\nEUR 35',
    from: '',
    until: '',
  };

  it('makes an offer, and records it', async () => {
    const createOffer = vi.fn<SubscriptionStore['createOffer']>(() => Promise.resolve(offer()));
    const error = await thrown(() =>
      act('create', { ...valid, from: '2027-01-01', until: '2027-02-01' }, { createOffer }),
    );
    expect(isRedirect(error) && error.location).toBe('/admin/subscriptions?done=create');
    expect(createOffer).toHaveBeenCalledWith({
      id: expect.any(String) as string,
      name: '12 months',
      services: ['catalogue', 'aide'],
      months: 12,
      days: 0,
      prices: { GBP: 3000, EUR: 3500 },
      availableFrom: new Date('2027-01-01T00:00:00Z'),
      availableUntil: new Date('2027-02-01T00:00:00Z'),
      createdBy: 'admin',
      introductory: false,
    });
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'offer.create',
        actorId: 'admin',
        after: expect.objectContaining({ services: ['catalogue', 'aide'] }) as unknown,
      }),
    );
  });

  /** A Stripe that makes each offer's Product and Price, or fails as told. */
  function fakeStripe(fails = false) {
    return {
      currency: 'GBP',
      offerPrice: vi.fn<StripeGateway['offerPrice']>(() =>
        fails ? Promise.reject(new Error('Stripe is down')) : Promise.resolve({ product: 'prod_1', price: 'price_1' }),
      ),
      retireOfferPrice: vi.fn<StripeGateway['retireOfferPrice']>(() =>
        fails ? Promise.reject(new Error('Stripe is down')) : Promise.resolve(),
      ),
      checkout: vi.fn<StripeGateway['checkout']>(),
      refund: vi.fn<StripeGateway['refund']>(),
      event: vi.fn<StripeGateway['event']>(),
    };
  }

  it('makes an introductory offer free, whatever prices are given, and never puts it to Stripe', async () => {
    const stripe = fakeStripe();
    const createOffer = vi.fn<SubscriptionStore['createOffer']>(() => Promise.resolve(offer({ introductory: true })));
    await thrown(() =>
      act(
        'create',
        { ...valid, name: '7 days free', months: '', days: '7', introductory: 'on' },
        { createOffer },
        stripe,
      ),
    );
    expect(stripe.offerPrice).not.toHaveBeenCalled();
    expect(createOffer.mock.calls[0]?.[0]).toMatchObject({ introductory: true, prices: {}, days: 7 });
    expect(createOffer.mock.calls[0]?.[0]).not.toHaveProperty('providers');
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({ after: expect.objectContaining({ introductory: true }) as unknown }),
    );
  });

  it('makes an offer with a price in the Stripe currency a Stripe Product and Price, and sells it through Stripe', async () => {
    const stripe = fakeStripe();
    const createOffer = vi.fn<SubscriptionStore['createOffer']>(() =>
      Promise.resolve(offer({ providers: ['stripe'] })),
    );
    await thrown(() => act('create', valid, { createOffer }, stripe));
    const [made] = createOffer.mock.calls[0] ?? [];
    expect(stripe.offerPrice).toHaveBeenCalledWith({ offerId: made?.id, name: '12 months', amount: 3000 });
    expect(made).toMatchObject({
      providers: ['stripe'],
      providerRefs: { stripe: { product: 'prod_1', price: 'price_1' } },
    });
    expect(record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        action: 'offer.create',
        after: expect.objectContaining({ providers: ['stripe'] }) as unknown,
      }),
    );

    // One without a price in it is not put to Stripe.
    createOffer.mockClear();
    await thrown(() => act('create', { ...valid, prices: 'EUR 35' }, { createOffer }, stripe));
    expect(stripe.offerPrice).toHaveBeenCalledOnce();
    expect(createOffer.mock.calls[0]?.[0]).not.toHaveProperty('providers');
  });

  it('makes no offer when Stripe cannot make its Product and Price', async () => {
    const createOffer = vi.fn<SubscriptionStore['createOffer']>();
    const result = await act('create', valid, { createOffer }, fakeStripe(true));
    expect(isActionFailure(result) && result.status).toBe(502);
    expect(isActionFailure(result) && result.data).toMatchObject({ problem: 'stripe', name: '12 months' });
    expect(createOffer).not.toHaveBeenCalled();
  });

  it("archives a retired offer's Stripe Price and Product, and retires it all the same when Stripe cannot", async () => {
    const refs = { product: 'prod_1', price: 'price_1' };
    const retireOffer = () => Promise.resolve(offer({ retiredAt: AFTER, providerRefs: { stripe: refs } }));
    const stripe = fakeStripe();
    await thrown(() => act('retire', { offer: 'o1' }, { retireOffer }, stripe));
    expect(stripe.retireOfferPrice).toHaveBeenCalledWith(refs);

    record.mockClear();
    const error = await thrown(() => act('retire', { offer: 'o1' }, { retireOffer }, fakeStripe(true)));
    expect(isRedirect(error) && error.location).toBe('/admin/subscriptions?done=retire');
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ action: 'offer.retire' }));
  });

  it.each([
    [{ name: '' }, 'name'],
    [{ name: 'x'.repeat(81) }, 'name'],
    [{ service: '' }, 'services'],
    [{ service: 'catalogue,old' }, 'services'],
    [{ months: '0', days: '0' }, 'period'],
    [{ prices: 'GBP thirty' }, 'prices'],
    [{ from: '2027-02-01', until: '2027-01-01' }, 'dates'],
  ])('refuses %o, keeping what was given', async (change, problem) => {
    const createOffer = vi.fn<SubscriptionStore['createOffer']>();
    const result = await act('create', { ...valid, ...change }, { createOffer });
    const name = 'name' in change ? change.name : valid.name;
    expect(isActionFailure(result) && result.data).toMatchObject({ problem, name: name.trim() });
    expect(createOffer).not.toHaveBeenCalled();
  });

  it('takes a date that is not one as none', async () => {
    const createOffer = vi.fn<SubscriptionStore['createOffer']>(() => Promise.resolve(offer()));
    await thrown(() => act('create', { ...valid, from: '2027-02-30x', until: 'later' }, { createOffer }));
    expect(createOffer).toHaveBeenCalledWith(expect.objectContaining({ availableFrom: null, availableUntil: null }));
  });

  it('retires an offer, recording it once', async () => {
    record.mockClear();
    const retireOffer = vi.fn<SubscriptionStore['retireOffer']>(() => Promise.resolve(offer({ retiredAt: AFTER })));
    const error = await thrown(() => act('retire', { offer: 'o1' }, { retireOffer }));
    expect(isRedirect(error) && error.location).toBe('/admin/subscriptions?done=retire');
    expect(retireOffer).toHaveBeenCalledWith('o1');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'offer.retire', before: { offer: 'o1', name: '12 months' } }),
    );

    record.mockClear();
    await thrown(() => act('retire', { offer: 'o1' }, { retireOffer: () => Promise.resolve(undefined) }));
    expect(record).not.toHaveBeenCalled();
  });
});
