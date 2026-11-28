import { describe, expect, it, vi } from 'vitest';

import {
  cachedEntitlements,
  ENTITLEMENT_CACHE_MS,
  subscribedBy,
} from '../../../../src/lib/server/subscriptions/entitlement.js';

import type { SubscribedOf } from '../../../../src/lib/server/subscriptions/entitlement.js';
import type { PatreonChecker, PatreonStatus } from '../../../../src/lib/server/subscriptions/patreon.js';
import type { SubscriptionStore } from '../../../../src/lib/server/subscriptions/store.js';

const until = new Date('2027-01-01T00:00:00Z');
/** Whether a user has access to a service, by credits or by Patreon, as a test says. */
const storeWith = (active: boolean, patreon = false) => {
  const status = vi.fn<SubscribedOf>((_user, service) =>
    Promise.resolve({ service, paidUntil: active ? until : null, active, patreon }),
  );
  return { status, store: status };
};

describe('cachedEntitlements', () => {
  it("keeps each user's of each service for a minute, then reads it again", async () => {
    const { status, store } = storeWith(true);
    let time = 1_000;
    const entitlement = cachedEntitlements(
      store,
      () => false,
      () => time,
    );
    expect(await entitlement({ id: 'u1' }, 'catalogue')).toEqual({
      service: 'catalogue',
      paidUntil: until,
      active: true,
      patreon: false,
      entitled: true,
    });
    await entitlement({ id: 'u1' }, 'catalogue');
    expect(status).toHaveBeenCalledOnce();
    expect(status).toHaveBeenCalledWith('u1', 'catalogue', new Date(1_000));
    time += ENTITLEMENT_CACHE_MS;
    await entitlement({ id: 'u1' }, 'catalogue');
    expect(status).toHaveBeenCalledTimes(2);
    await entitlement({ id: 'u2' }, 'catalogue');
    await entitlement({ id: 'u1' }, 'aide');
    expect(status).toHaveBeenCalledTimes(4);
  });

  it('entitles an admin, subscribed or not, a patron, and reads the time now by default', async () => {
    const entitlement = cachedEntitlements(storeWith(false).store, user => user.role === 'admin');
    expect(await entitlement({ id: 'u1', role: 'admin' }, 'catalogue')).toMatchObject({
      active: false,
      entitled: true,
    });
    expect(await entitlement({ id: 'u2', role: 'user' }, 'catalogue')).toMatchObject({ entitled: false });
    const patron = cachedEntitlements(storeWith(false, true).store, () => false);
    expect(await patron({ id: 'u3' }, 'catalogue')).toMatchObject({ active: false, patreon: true, entitled: true });
  });

  it('keeps at most ten thousand, forgetting the oldest first', async () => {
    const { status, store } = storeWith(true);
    const entitlement = cachedEntitlements(
      store,
      () => false,
      () => 0,
    );
    for (let user = 0; user <= 10_000; user++) await entitlement({ id: `u${String(user)}` }, 'catalogue');
    status.mockClear();
    await entitlement({ id: 'u10000' }, 'catalogue');
    expect(status).not.toHaveBeenCalled();
    await entitlement({ id: 'u0' }, 'catalogue');
    expect(status).toHaveBeenCalledOnce();
  });
});

describe('subscribedBy', () => {
  const now = new Date('2026-11-20T00:00:00Z');
  // The services' tree, as the accounts begin: Mondarth, over Apps, over the Catalogue and AIDE.
  const SERVICES = [
    { id: 'mondarth', parentId: null },
    { id: 'apps', parentId: 'mondarth' },
    { id: 'catalogue', parentId: 'apps' },
    { id: 'aide', parentId: 'apps' },
  ];
  const credits = {
    status: vi.fn(() => Promise.resolve({ paidUntil: until, active: true })),
    services: () => Promise.resolve(SERVICES),
  } as unknown as Pick<SubscriptionStore, 'status' | 'services'>;

  it('is by credits alone where the catalogue does not offer Patreon', async () => {
    expect(await subscribedBy(credits)('u1', 'catalogue', now)).toEqual({
      service: 'catalogue',
      paidUntil: until,
      active: true,
      patreon: false,
    });
    expect(credits.status).toHaveBeenCalledWith('u1', 'catalogue', now);
  });

  it('asks Patreon too, as of the same time, which gives the catalogue by a tier mapped to it or above it', async () => {
    const pledging = (services: string[]) =>
      vi.fn<PatreonChecker['status']>(() =>
        Promise.resolve({
          linked: true,
          subscribed: services.length > 0,
          services,
          membership: null,
        } satisfies PatreonStatus),
      );
    for (const [services, patreon] of [
      [['catalogue'], true],
      [['apps'], true],
      [['aide'], false],
      [[], false],
    ] as const) {
      const status = pledging([...services]);
      expect(await subscribedBy(credits, { status })('u1', 'catalogue', now)).toEqual({
        service: 'catalogue',
        paidUntil: until,
        active: true,
        patreon,
      });
      expect(status).toHaveBeenCalledWith('u1', { now });
    }
  });
});
