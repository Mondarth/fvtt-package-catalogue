import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readFileSync } from 'node:fs';

import { eq, sql } from 'drizzle-orm';

import {
  accountIdentity,
  emailIdentity,
  identityHasher,
  knownIdentitiesOf,
} from '../../../../src/lib/server/accounts/identities.js';
import { accounts, introductoryClaims, knownIdentities, users } from '../../../../src/lib/server/accounts/schema.js';
import { testDatabase } from '../../support/pglite.js';

import type { Database } from '../../../../src/lib/server/db/database.js';

const SECRET = 'a-test-secret-a-test-secret-a-test-secret';
const at = (iso: string) => new Date(iso);

let db: Database;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await testDatabase());
  await db.insert(users).values([
    { id: 'u1', name: 'One', email: 'One@Example.test', handle: 'amber-fox-oak-01' },
    { id: 'u2', name: 'Two', email: 'two@example.test', handle: 'bold-owl-elm-02' },
  ]);
  await db.insert(accounts).values({ id: 'a1', providerId: 'github', accountId: '42', userId: 'u1' });
});

afterEach(() => close());

describe('hashing identities', () => {
  it('is keyed, one-way and stable, an address however it is written', () => {
    const hash = identityHasher(SECRET);
    expect(hash(emailIdentity(' One@Example.TEST '))).toBe(hash(emailIdentity('one@example.test')));
    expect(hash(emailIdentity('one@example.test'))).toMatch(/^[0-9a-f]{64}$/);
    expect(hash(emailIdentity('one@example.test'))).not.toContain('example');
    // Another key, another hash; an address and an account apart, whatever their text.
    expect(identityHasher(`${SECRET}!`)(emailIdentity('one@example.test'))).not.toBe(
      hash(emailIdentity('one@example.test')),
    );
    expect(hash({ kind: 'email', value: 'github:42' })).not.toBe(hash(accountIdentity('github', '42')));
  });
});

describe('the known identities', () => {
  it("remember a user's address and sign-in accounts, once each, and nothing for no one", async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    const hashes = await identities.remember('u1', at('2026-11-20T00:00:00Z'));
    expect(hashes).toHaveLength(2);
    await identities.remember('u1', at('2026-11-21T00:00:00Z'));
    const rows = await db.select().from(knownIdentities);
    expect(rows.map(row => row.kind).sort()).toEqual(['account', 'email']);
    // First seen as first remembered.
    expect(rows.every(row => row.firstSeenAt.getTime() === at('2026-11-20T00:00:00Z').getTime())).toBe(true);
    expect(await identities.remember('nobody')).toEqual([]);
    expect(await identities.rememberThese([])).toEqual([]);
  });

  it('outlive the user, so that one made again by the same address stands where the first did', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.claimIntroductory('u1', ['catalogue', 'aide'], at('2026-11-21T00:00:00Z'));
    await identities.claimIntroductory('u1', ['catalogue']);
    await identities.refusePurchases('u1', at('2026-11-22T00:00:00Z'));
    await db.delete(users).where(eq(users.id, 'u1'));
    await db.insert(users).values({ id: 'u3', name: 'Again', email: 'one@example.test', handle: 'calm-elk-ash-03' });
    expect(await identities.standing('u3')).toEqual({
      introductoryClaimed: ['aide', 'catalogue'],
      purchasesRefusedAt: at('2026-11-22T00:00:00Z'),
    });
    // Another person stands clear.
    expect(await identities.standing('u2')).toEqual({ introductoryClaimed: [], purchasesRefusedAt: null });
  });

  it('know a user by a sign-in account another profile had, whatever its address', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.refusePurchases('u1', at('2026-11-22T00:00:00Z'));
    await db.delete(users).where(eq(users.id, 'u1'));
    await db.insert(accounts).values({ id: 'a2', providerId: 'github', accountId: '42', userId: 'u2' });
    expect((await identities.standing('u2')).purchasesRefusedAt).toEqual(at('2026-11-22T00:00:00Z'));
  });

  it('allow purchases again, as an admin decides, and give the first refusal of several', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.refusePurchases('u2', at('2026-11-21T00:00:00Z'));
    await identities.refusePurchases('u1', at('2026-11-22T00:00:00Z'));
    // u2 goes, and u1 takes their address, refused a day before u1's own sign-in.
    await db.delete(users).where(eq(users.id, 'u2'));
    await db.update(users).set({ email: 'two@example.test' }).where(eq(users.id, 'u1'));
    expect((await identities.standing('u1')).purchasesRefusedAt).toEqual(at('2026-11-21T00:00:00Z'));
    await identities.allowPurchases('u1');
    expect((await identities.standing('u1')).purchasesRefusedAt).toBeNull();
  });

  it('stand no one clear who is not there, and mark nothing for them', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    expect(await identities.standing('nobody')).toEqual({ introductoryClaimed: [], purchasesRefusedAt: null });
    await identities.claimIntroductory('nobody', ['catalogue']);
    await identities.refusePurchases('nobody');
    expect(await db.select().from(knownIdentities)).toEqual([]);
  });
});

describe('forgetting an identity', () => {
  /** Remembers a profile's identities, as deleting it does, then deletes it. */
  async function deleteProfile(identities: ReturnType<typeof knownIdentitiesOf>, userId: string) {
    await identities.remember(userId);
    await db.delete(users).where(eq(users.id, userId));
  }

  it("forgets a deleted profile's address and sign-in account, and their introductory claims, as if never known", async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.claimIntroductory('u1', ['catalogue']);
    await deleteProfile(identities, 'u1');
    const hash = identityHasher(SECRET);

    // However the address is written.
    expect(await identities.forget(emailIdentity(' ONE@example.test '))).toEqual({
      outcome: 'forgotten',
      hash: hash(emailIdentity('one@example.test')),
      introductoryClaimed: ['catalogue'],
    });
    expect(await identities.forget(accountIdentity('github', '42'))).toMatchObject({ outcome: 'forgotten' });
    expect(await db.select().from(knownIdentities)).toEqual([]);
    expect(await db.select().from(introductoryClaims)).toEqual([]);

    // A new profile with the same address stands as anyone new: no introductory offer claimed.
    await db.insert(users).values({ id: 'u3', name: 'Again', email: 'one@example.test', handle: 'calm-elk-ash-03' });
    expect(await identities.standing('u3')).toEqual({ introductoryClaimed: [], purchasesRefusedAt: null });
  });

  it('forgets nothing that a profile still uses, nor anything it never knew', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.remember('u1');
    expect(await identities.forget(emailIdentity('One@Example.test'))).toMatchObject({ outcome: 'in-use' });
    expect(await identities.forget(accountIdentity('github', '42'))).toMatchObject({ outcome: 'in-use' });
    expect(await db.select().from(knownIdentities)).toHaveLength(2);
    expect(await identities.forget(emailIdentity('stranger@example.test'))).toMatchObject({ outcome: 'unknown' });
  });

  it('forgets no identity whose purchases are refused, saying since when', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.refusePurchases('u1', at('2026-11-20T00:00:00Z'));
    await deleteProfile(identities, 'u1');
    expect(await identities.forget(emailIdentity('one@example.test'))).toMatchObject({
      outcome: 'purchases-refused',
      purchasesRefusedAt: at('2026-11-20T00:00:00Z'),
    });
    expect(await db.select().from(knownIdentities)).toHaveLength(2);
  });
});

// Regression: forgetting a deleted profile's address left the introductory claims of its sign-in accounts, which an
// admin is rarely given, so the person, signing up again with the same account, was offered no introductory offer.
describe('forgetting an address of a profile that claimed an introductory offer', () => {
  it('forgets the claims its sign-in accounts made with it, so that signing up again with them claims anew', async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    // u2 claims too, at another time: its claims are its own, and stay.
    await identities.claimIntroductory('u2', ['catalogue'], at('2026-11-21T00:00:00Z'));
    await identities.claimIntroductory('u1', ['catalogue'], at('2026-11-20T00:00:00Z'));
    await identities.remember('u1');
    await db.delete(users).where(eq(users.id, 'u1'));

    expect(await identities.forget(emailIdentity('one@example.test'))).toMatchObject({
      outcome: 'forgotten',
      introductoryClaimed: ['catalogue'],
    });
    // Signing up again with the same GitHub account, and the same address.
    await db.insert(users).values({ id: 'u3', name: 'Again', email: 'one@example.test', handle: 'calm-elk-ash-03' });
    await db.insert(accounts).values({ id: 'a3', providerId: 'github', accountId: '42', userId: 'u3' });
    expect(await identities.standing('u3')).toEqual({ introductoryClaimed: [], purchasesRefusedAt: null });
    expect(await identities.standing('u2')).toMatchObject({ introductoryClaimed: ['catalogue'] });
  });
});

describe('the migration forgetting the claims an earlier forgetting left', () => {
  const MIGRATION = readFileSync(
    new URL('../../../../drizzle/0008_forget-orphan-introductory-claims.sql', import.meta.url),
    'utf8',
  );

  it("forgets a claim among which no address is known, as a forgotten address's, and keeps every other", async () => {
    const identities = knownIdentitiesOf(db, SECRET);
    await identities.claimIntroductory('u1', ['catalogue'], at('2026-11-20T00:00:00Z'));
    await identities.claimIntroductory('u2', ['catalogue'], at('2026-11-21T00:00:00Z'));
    // u1 deleted, and its address forgotten as it was before claims went with it: its account's claim was left.
    const address = identityHasher(SECRET)(emailIdentity('one@example.test'));
    await db.delete(users).where(eq(users.id, 'u1'));
    await db.delete(introductoryClaims).where(eq(introductoryClaims.hash, address));
    await db.delete(knownIdentities).where(eq(knownIdentities.hash, address));
    expect(await db.select().from(introductoryClaims)).toHaveLength(2);

    await db.execute(sql.raw(MIGRATION));

    const left = await db.select().from(introductoryClaims);
    expect(left.map(claim => claim.claimedAt.toISOString())).toEqual(['2026-11-21T00:00:00.000Z']);
    // Signing up again with the same GitHub account, the person claims anew; u2 still has its claim.
    await db.insert(users).values({ id: 'u3', name: 'Again', email: 'one@example.test', handle: 'calm-elk-ash-03' });
    await db.insert(accounts).values({ id: 'a3', providerId: 'github', accountId: '42', userId: 'u3' });
    expect(await identities.standing('u3')).toEqual({ introductoryClaimed: [], purchasesRefusedAt: null });
    expect(await identities.standing('u2')).toMatchObject({ introductoryClaimed: ['catalogue'] });
  });
});
