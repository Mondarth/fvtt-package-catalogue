/**
 * Subscriptions: which services a user has access to, until when, and the credits and offers that make it so.
 *
 * A credit gives each service it names a span of its own. A user has access to a service until the latest span of it,
 * or of any service above it, ends (see `services.ts`). Time bought or granted is fixed when it is: each service's span
 * starts at the later of now and when access to that service would otherwise end, and runs for its period in calendar
 * months and days, so a price changed meanwhile changes nothing already bought. A credit's own start and end are the
 * earliest and latest of its spans. A payment is credited once, however often its provider says so, by its provider
 * and reference.
 *
 * Each change to a user's credits is made in a transaction that holds their profile, so that two at once cannot both
 * start from the same end.
 */
import { randomUUID } from 'node:crypto';

import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';

import { users } from '../accounts/schema.js';
import { isUniqueViolation } from '../db/errors.js';
import { accessOf, addService, listServices } from './services.js';
import { addPeriod } from './period.js';
import {
  creditServices,
  offerServices,
  subscriptionCheckouts,
  subscriptionCredits,
  subscriptionOffers,
  subscriptionServices,
} from './schema.js';

import type { Database } from '../db/database.js';
import type { Service, ServiceInput } from './services.js';
import type { Period } from './period.js';
import type { CheckoutStatus, CreditSource, DisputeState, OfferProviderRefs, RefundReason } from './schema.js';

/** Whether a user has access to a service, and until when. */
export interface SubscriptionStatus {
  /** When access to it ends, counting time on the services above it; none if they have never had it. */
  readonly paidUntil: Date | null;
  readonly active: boolean;
}

/** When a user's access to each service ends, counting time on the services above it: none for one never had. */
export type Access = Readonly<Record<string, Date>>;

/** A credit, as it is read back. */
export type Credit = typeof subscriptionCredits.$inferSelect;

/** The span a credit gives a service. */
export interface ServiceSpan {
  readonly service: string;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** A credit, with the span it gives each of its services. */
export type CreditSpans = Credit & { readonly spans: readonly ServiceSpan[] };

/** An offer, as it is read back, with the services it adds time to. */
export type Offer = typeof subscriptionOffers.$inferSelect & { readonly services: readonly string[] };

/** A purchase begun, as it is read back. */
export type Checkout = typeof subscriptionCheckouts.$inferSelect;

/** A purchase to begin: who buys which offer, through which provider, and when they consented. */
export interface CheckoutInput {
  readonly userId: string;
  readonly offerId: string;
  readonly provider: string;
  readonly consentedAt: Date;
}

/** Time credited for a payment, or granted. */
export interface CreditInput extends Period {
  readonly userId: string;
  /** The services it gives time to: one at least. */
  readonly services: readonly string[];
  readonly source: CreditSource;
  readonly provider?: string | null | undefined;
  readonly method?: string | null | undefined;
  readonly externalRef?: string | null | undefined;
  readonly providerAccount?: string | null | undefined;
  readonly offerId?: string | null | undefined;
  /** What was paid in all, tax included, in the minor unit of `currencyPaid`. */
  readonly amountPaid?: number | null | undefined;
  readonly currencyPaid?: string | null | undefined;
  readonly grantedBy?: string | null | undefined;
  readonly note?: string | null | undefined;
}

/** A new offer. */
export interface OfferInput extends Period {
  /** Its id, where it was put to a provider first; a new one otherwise. */
  readonly id?: string | undefined;
  readonly name: string;
  /** The services it adds time to: one at least. */
  readonly services: readonly string[];
  readonly prices: Readonly<Record<string, number>>;
  readonly availableFrom?: Date | null | undefined;
  readonly availableUntil?: Date | null | undefined;
  readonly createdBy: string;
  /** The payment providers it is put to, and what each knows it by. */
  readonly providers?: readonly string[] | undefined;
  readonly providerRefs?: OfferProviderRefs | undefined;
  /** Whether it is an introductory offer: free, claimed once a person by an account never subscribed. */
  readonly introductory?: boolean | undefined;
}

/** A refund, or a dispute lost, to take back the time it paid for. */
export interface TakeBack {
  readonly creditId: string;
  /** What has been refunded of its payment in all, now; the whole of it for a dispute lost. */
  readonly refunded: number;
  /** What was paid, in the same unit. */
  readonly amount: number;
  /** How a dispute of it now stands, for one lost. */
  readonly disputed?: DisputeState | undefined;
}

/** What taking time back did: how many days, and when access to each of the credit's services ended before and after. */
export interface TakenBack {
  readonly days: number;
  readonly before: Access;
  readonly after: Access;
}

/** Why a buyer asked for a refund, where they said: a reason they chose, and, for `other`, their own words. */
export interface GivenReason {
  readonly reason: RefundReason;
  readonly text?: string | undefined;
}

/** A credit an admin is to act on, such as a refund asked for or a dispute open, with its buyer. */
export interface RefundRequest {
  readonly credit: Credit;
  readonly handle: string;
}

/** What changing when access to a service ends did. */
export interface Changed {
  readonly before: Date | null;
  readonly after: Date | null;
}

/** What the website asks of subscriptions. */
export interface SubscriptionStore {
  /** Every service, with how many offers on sale add time to each (see `services.ts`). */
  services(): Promise<Service[]>;
  /** Adds a service, under another or at the top. */
  addService(input: ServiceInput): Promise<Service | 'taken' | 'no-parent'>;
  /** Whether a user has access to a service, counting time on the services above it. */
  status(userId: string, service: string, now?: Date): Promise<SubscriptionStatus>;
  /** When a user's access to each service ends. */
  access(userId: string): Promise<Access>;
  /** A user's credits, the latest first, each with its spans. */
  history(userId: string): Promise<CreditSpans[]>;
  /**
   * Credits time: each of its services from the later of now and when access to it ends, for its period.
   *
   * @returns The credit, or `duplicate` for a payment credited already
   */
  credit(input: CreditInput, now?: Date): Promise<CreditSpans | 'duplicate'>;
  /**
   * Sets when a user's access to a service ends: a later end adds a granted credit to reach it; an earlier one cuts
   * their own spans of it back to it, now among them, which ends them. Time on a service above it is not touched.
   */
  setEnd(userId: string, service: string, end: Date, by: string, note: string | null, now?: Date): Promise<Changed>;
  /** Every offer, the newest first, retired ones too. */
  offers(): Promise<Offer[]>;
  /** The offers on sale now. */
  activeOffers(now?: Date): Promise<Offer[]>;
  /** An offer, retired or not. */
  offer(id: string): Promise<Offer | undefined>;
  createOffer(input: OfferInput): Promise<Offer>;
  /** Retires an offer: it is offered no longer. Does nothing to one retired already. */
  retireOffer(id: string, now?: Date): Promise<Offer | undefined>;
  /** The credit a provider's payment made, by the provider's reference for it. */
  creditOf(provider: string, externalRef: string): Promise<Credit | undefined>;
  /** Begins a purchase, before the buyer is sent to the provider's checkout. */
  openCheckout(input: CheckoutInput): Promise<Checkout>;
  /** Records the provider's reference for a purchase's checkout, once it is made. */
  attachSession(id: string, sessionId: string): Promise<void>;
  /** A purchase, by the catalogue's id for it, or else by the provider's for its checkout. */
  checkoutOf(provider: string, id: string | undefined, sessionId: string): Promise<Checkout | undefined>;
  /**
   * Records how a purchase now stands. A paid one, or one closed without payment, is not changed again: an event
   * Stripe sends late, or twice, cannot undo it.
   */
  settleCheckout(id: string, status: CheckoutStatus, creditId?: string, now?: Date): Promise<void>;
  /** A user's purchases still being paid for: finished at the checkout with a payment that confirms later. */
  processingCheckouts(userId: string): Promise<Checkout[]>;
  /**
   * Takes back the time a refund, or a dispute lost, paid for: its share of the credit's days, as much as has been
   * refunded of its payment in all, rounded down to whole days, and all of them once all of it has; less what earlier
   * refunds took. The days come off the end of the user's own time on each of the credit's services, wherever the
   * credit falls in it, used or not.
   *
   * @returns What it took, `duplicate` for nothing more refunded than already taken back, or `undefined` for no such
   *   credit
   */
  takeBack(input: TakeBack, now?: Date): Promise<TakenBack | 'duplicate' | undefined>;
  /** Records how a dispute of a credit's payment stands, and, as it is opened, when. */
  setDisputed(creditId: string, state: DisputeState, now?: Date): Promise<void>;
  /**
   * Records that a credit's buyer asked to cancel it and be refunded, once: asking again changes nothing.
   *
   * @returns The credit, or `undefined` for none of theirs that was paid for and is not refunded in full
   */
  requestRefund(userId: string, creditId: string, reason?: GivenReason, now?: Date): Promise<Credit | undefined>;
  /** The refunds asked for since each credit was last refunded, oldest first, with their buyers. */
  refundRequests(): Promise<RefundRequest[]>;
  /** The payments disputed whose disputes are still being decided, the longest open first, with their buyers. */
  openDisputes(): Promise<RefundRequest[]>;
  /** A credit, by its id, with its spans. */
  creditById(id: string): Promise<CreditSpans | undefined>;
  /** The checkout that made a credit, if one did. */
  checkoutOfCredit(creditId: string): Promise<Checkout | undefined>;
}

/** A day, in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How many days a credit's period runs from its start: its share of them, rounded down, is what a partial refund takes
 * back.
 *
 * @param credit - The credit
 * @returns Its days
 */
export function creditDays(credit: Pick<Credit, 'startsAt' | 'months' | 'days'>): number {
  return Math.round((addPeriod(credit.startsAt, credit).getTime() - credit.startsAt.getTime()) / DAY_MS);
}

/**
 * The days of a credit that so much refunded of its payment pays for: the most whose refund, as one is suggested
 * (`suggestedRefund`: their share of the payment, rounded down to a whole minor unit), is no more than it; none for
 * nothing refunded, and all of them once all of it is. The inverse of the suggestion, so that a refund takes back
 * exactly the days it was suggested for, not a day fewer for the pennies the rounding left. Exact while a day is worth at
 * least a minor unit (a year for £3.65 or more): cheaper, several days round to the same refund, and this takes the most.
 *
 * @param days - All the credit's days
 * @param refunded - What is refunded of its payment, in the minor unit
 * @param amount - Its payment, in the minor unit
 * @returns The days
 */
export function daysRefunded(days: number, refunded: number, amount: number): number {
  if (refunded <= 0) return 0;
  if (refunded >= amount) return days;
  return Math.min(days, Math.ceil(((refunded + 1) * days) / amount) - 1);
}

/** How a purchase may stand before it changes: one paid, failed or expired is settled for good. */
const UNSETTLED: readonly CheckoutStatus[] = ['open', 'processing'];

/**
 * The store, over the database.
 *
 * @param db - The database
 * @returns The store
 */
export function subscriptionStore(db: Database): SubscriptionStore {
  /** When the user's own time on each service ends: the latest of their spans of it. */
  async function ownEnds(on: Pick<Database, 'select'>, userId: string): Promise<Map<string, Date>> {
    const spans = await on
      .select({ service: creditServices.serviceId, endsAt: creditServices.endsAt })
      .from(creditServices)
      .innerJoin(subscriptionCredits, eq(subscriptionCredits.id, creditServices.creditId))
      .where(eq(subscriptionCredits.userId, userId))
      .orderBy(asc(creditServices.endsAt));
    // The latest of each service's spans is the last of it.
    return new Map(spans.map(({ service, endsAt }) => [service, endsAt]));
  }

  /** When a user's access to each service ends, in a transaction or not. */
  async function accessNow(on: Pick<Database, 'select'>, userId: string): Promise<Access> {
    const list = await on
      .select({ id: subscriptionServices.id, parentId: subscriptionServices.parentId })
      .from(subscriptionServices);
    return accessOf(list, await ownEnds(on, userId));
  }

  /** Holds a user's profile until the transaction ends, so that changes to their credits come one after another. */
  const hold = (tx: Pick<Database, 'select'>, userId: string) =>
    tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');

  /** The user's own spans of a service that run past a time end there; one that starts after it is left as nothing. */
  const cut = (tx: Pick<Database, 'select' | 'update'>, userId: string, service: string, end: Date) =>
    tx
      .update(creditServices)
      .set({ startsAt: sql`least(${creditServices.startsAt}, ${end.toISOString()}::timestamptz)`, endsAt: end })
      .where(
        and(
          eq(creditServices.serviceId, service),
          gt(creditServices.endsAt, end),
          inArray(
            creditServices.creditId,
            tx
              .select({ id: subscriptionCredits.id })
              .from(subscriptionCredits)
              .where(eq(subscriptionCredits.userId, userId)),
          ),
        ),
      );

  /** Sets each of the user's credits' start and end to the earliest and latest of its spans, once they change. */
  const fitCredits = (tx: Pick<Database, 'execute'>, userId: string) =>
    tx.execute(sql`
      update ${subscriptionCredits} set starts_at = spans.starts, ends_at = spans.ends
      from (
        select credit_id, min(starts_at) as starts, max(ends_at) as ends from ${creditServices} group by credit_id
      ) as spans
      where spans.credit_id = ${subscriptionCredits.id} and ${subscriptionCredits.userId} = ${userId}`);

  /**
   * Makes a credit, with its spans: each service's from the later of now and when access to it ends.
   * @returns It
   */
  async function makeCredit(
    tx: Pick<Database, 'select' | 'insert'>,
    values: Omit<typeof subscriptionCredits.$inferInsert, 'id' | 'startsAt' | 'endsAt'> & { userId: string },
    services: readonly string[],
    span: (from: Date) => Date,
    now: Date,
  ): Promise<CreditSpans> {
    if (services.length === 0) throw new Error('A credit gives time to one service at least');
    const access = await accessNow(tx, values.userId);
    const spans = services.map(service => {
      const end = access[service];
      const startsAt = end !== undefined && end > now ? end : now;
      return { service, startsAt, endsAt: span(startsAt) };
    });
    const [made] = await tx
      .insert(subscriptionCredits)
      .values({
        id: randomUUID(),
        ...values,
        startsAt: new Date(Math.min(...spans.map(({ startsAt }) => startsAt.getTime()))),
        endsAt: new Date(Math.max(...spans.map(({ endsAt }) => endsAt.getTime()))),
      })
      .returning();
    // An insert returns what it made.
    /* v8 ignore next */
    if (made === undefined) throw new Error('The credit was not made');
    await tx
      .insert(creditServices)
      .values(
        spans.map(({ service, startsAt, endsAt }) => ({ creditId: made.id, serviceId: service, startsAt, endsAt })),
      );
    return { ...made, spans };
  }

  /** Each of some offers, with the services it adds time to. */
  async function withServices(rows: (typeof subscriptionOffers.$inferSelect)[]): Promise<Offer[]> {
    if (rows.length === 0) return [];
    const links = await db
      .select()
      .from(offerServices)
      .where(
        inArray(
          offerServices.offerId,
          rows.map(({ id }) => id),
        ),
      )
      .orderBy(asc(offerServices.serviceId));
    return rows.map(row => ({
      ...row,
      services: links.filter(({ offerId }) => offerId === row.id).map(({ serviceId }) => serviceId),
    }));
  }

  return {
    services: () => listServices(db),
    addService: input => addService(db, input),
    async status(userId, service, now = new Date()) {
      const end = (await accessNow(db, userId))[service] ?? null;
      return { paidUntil: end, active: end !== null && end > now };
    },

    access: userId => accessNow(db, userId),

    async history(userId) {
      const [credits, spans] = await Promise.all([
        db
          .select()
          .from(subscriptionCredits)
          .where(eq(subscriptionCredits.userId, userId))
          .orderBy(desc(subscriptionCredits.startsAt), desc(subscriptionCredits.createdAt)),
        db
          .select({
            creditId: creditServices.creditId,
            service: creditServices.serviceId,
            startsAt: creditServices.startsAt,
            endsAt: creditServices.endsAt,
          })
          .from(creditServices)
          .innerJoin(subscriptionCredits, eq(subscriptionCredits.id, creditServices.creditId))
          .where(eq(subscriptionCredits.userId, userId))
          .orderBy(asc(creditServices.serviceId)),
      ]);
      return credits.map(credit => ({
        ...credit,
        spans: spans
          .filter(({ creditId }) => creditId === credit.id)
          .map(({ service, startsAt, endsAt }) => ({ service, startsAt, endsAt })),
      }));
    },

    async credit(input, now = new Date()) {
      const { services, months, days, ...rest } = input;
      try {
        return await db.transaction(async tx => {
          await hold(tx, input.userId);
          return makeCredit(
            tx,
            {
              userId: rest.userId,
              source: rest.source,
              provider: rest.provider ?? null,
              method: rest.method ?? null,
              externalRef: rest.externalRef ?? null,
              providerAccount: rest.providerAccount ?? null,
              offerId: rest.offerId ?? null,
              amountPaid: rest.amountPaid ?? null,
              currencyPaid: rest.currencyPaid ?? null,
              months,
              days,
              grantedBy: rest.grantedBy ?? null,
              note: rest.note ?? null,
            },
            services,
            from => addPeriod(from, { months, days }),
            now,
          );
        });
      } catch (error) {
        if (isUniqueViolation(error)) return 'duplicate';
        throw error;
      }
    },

    async setEnd(userId, service, end, by, note, now = new Date()) {
      return db.transaction(async tx => {
        await hold(tx, userId);
        const before = (await accessNow(tx, userId))[service] ?? null;
        const from = before !== null && before > now ? before : now;
        if (end > from) {
          await makeCredit(tx, { userId, source: 'grant', grantedBy: by, note }, [service], () => end, now);
        } else {
          // Who granted or paid for each is kept; the audit log records who changed its end.
          await cut(tx, userId, service, end);
          await fitCredits(tx, userId);
        }
        return { before, after: (await accessNow(tx, userId))[service] ?? null };
      });
    },

    offers: async () =>
      withServices(await db.select().from(subscriptionOffers).orderBy(desc(subscriptionOffers.createdAt))),

    async offer(id) {
      const [found] = await withServices(
        await db.select().from(subscriptionOffers).where(eq(subscriptionOffers.id, id)),
      );
      return found;
    },

    async creditOf(provider, externalRef) {
      const [found] = await db
        .select()
        .from(subscriptionCredits)
        .where(and(eq(subscriptionCredits.provider, provider), eq(subscriptionCredits.externalRef, externalRef)));
      return found;
    },

    async openCheckout(input) {
      const [made] = await db
        .insert(subscriptionCheckouts)
        .values({ id: randomUUID(), ...input })
        .returning();
      // An insert returns what it made.
      /* v8 ignore next */
      if (made === undefined) throw new Error('The checkout was not made');
      return made;
    },

    async attachSession(id, sessionId) {
      await db.update(subscriptionCheckouts).set({ sessionId }).where(eq(subscriptionCheckouts.id, id));
    },

    async checkoutOf(provider, id, sessionId) {
      const [found] = await db
        .select()
        .from(subscriptionCheckouts)
        .where(
          and(
            eq(subscriptionCheckouts.provider, provider),
            id === undefined
              ? eq(subscriptionCheckouts.sessionId, sessionId)
              : or(eq(subscriptionCheckouts.id, id), eq(subscriptionCheckouts.sessionId, sessionId)),
          ),
        );
      return found;
    },

    async settleCheckout(id, status, creditId, now = new Date()) {
      await db
        .update(subscriptionCheckouts)
        .set({ status, updatedAt: now, ...(creditId !== undefined && { creditId }) })
        .where(and(eq(subscriptionCheckouts.id, id), inArray(subscriptionCheckouts.status, [...UNSETTLED])));
    },

    async takeBack(input, now = new Date()) {
      return db.transaction(async tx => {
        const [credit] = await tx
          .select()
          .from(subscriptionCredits)
          .where(eq(subscriptionCredits.id, input.creditId))
          .for('update');
        if (credit === undefined) return undefined;
        await hold(tx, credit.userId);
        if (input.refunded <= credit.refundedAmount) {
          if (input.disputed !== undefined && input.disputed !== credit.disputed) {
            await tx
              .update(subscriptionCredits)
              .set({ disputed: input.disputed })
              .where(eq(subscriptionCredits.id, credit.id));
          }
          return 'duplicate';
        }
        const all = creditDays(credit);
        const days =
          daysRefunded(all, input.refunded, input.amount) - daysRefunded(all, credit.refundedAmount, input.amount);
        const services = (
          await tx
            .select({ service: creditServices.serviceId })
            .from(creditServices)
            .where(eq(creditServices.creditId, credit.id))
        ).map(({ service }) => service);
        const of = (access: Access): Access =>
          Object.fromEntries(services.flatMap(service => Object.entries(access).filter(([id]) => id === service)));
        const before = of(await accessNow(tx, credit.userId));
        if (days > 0) {
          // Off the end of the user's own time on each, wherever the credit falls: each span past it now ends there.
          const own = await ownEnds(tx, credit.userId);
          for (const service of services) {
            // The credit gives the service a span, so the user has time on it.
            /* v8 ignore next */
            const end = own.get(service) ?? now;
            await cut(tx, credit.userId, service, new Date(end.getTime() - days * DAY_MS));
          }
          await fitCredits(tx, credit.userId);
        }
        await tx
          .update(subscriptionCredits)
          .set({
            refundedAmount: Math.min(input.refunded, input.amount),
            refundedAt: now,
            ...(input.disputed !== undefined && { disputed: input.disputed }),
          })
          .where(eq(subscriptionCredits.id, credit.id));
        return { days, before, after: of(await accessNow(tx, credit.userId)) };
      });
    },

    async setDisputed(creditId, state, now = new Date()) {
      await db
        .update(subscriptionCredits)
        .set({
          disputed: state,
          // When it was opened: kept as it is decided, and set afresh only for a dispute opened after another closed.
          ...(state === 'open' && {
            disputedAt: sql`case when ${subscriptionCredits.disputed} = 'open' then ${subscriptionCredits.disputedAt} else ${now.toISOString()}::timestamptz end`,
          }),
        })
        .where(eq(subscriptionCredits.id, creditId));
    },

    async creditById(id) {
      const [found] = await db.select().from(subscriptionCredits).where(eq(subscriptionCredits.id, id));
      if (found === undefined) return undefined;
      const spans = await db
        .select({ service: creditServices.serviceId, startsAt: creditServices.startsAt, endsAt: creditServices.endsAt })
        .from(creditServices)
        .where(eq(creditServices.creditId, id))
        .orderBy(asc(creditServices.serviceId));
      return { ...found, spans };
    },

    async checkoutOfCredit(creditId) {
      const [found] = await db.select().from(subscriptionCheckouts).where(eq(subscriptionCheckouts.creditId, creditId));
      return found;
    },

    openDisputes: () =>
      db
        .select({ credit: subscriptionCredits, handle: users.handle })
        .from(subscriptionCredits)
        .innerJoin(users, eq(users.id, subscriptionCredits.userId))
        .where(eq(subscriptionCredits.disputed, 'open'))
        .orderBy(asc(subscriptionCredits.disputedAt)),

    async requestRefund(userId, creditId, reason, now = new Date()) {
      const [credit] = await db
        .select()
        .from(subscriptionCredits)
        .where(and(eq(subscriptionCredits.id, creditId), eq(subscriptionCredits.userId, userId)));
      if (credit?.source !== 'payment' || credit.amountPaid === null || credit.refundedAmount >= credit.amountPaid) {
        return undefined;
      }
      if (
        credit.refundRequestedAt !== null &&
        (credit.refundedAt === null || credit.refundedAt < credit.refundRequestedAt)
      ) {
        return credit;
      }
      const [asked] = await db
        .update(subscriptionCredits)
        .set({
          refundRequestedAt: now,
          refundReason: reason?.reason ?? null,
          refundReasonText: reason?.reason === 'other' ? (reason.text ?? null) : null,
        })
        .where(eq(subscriptionCredits.id, creditId))
        .returning();
      return asked;
    },

    async refundRequests() {
      const found = await db
        .select({ credit: subscriptionCredits, handle: users.handle })
        .from(subscriptionCredits)
        .innerJoin(users, eq(users.id, subscriptionCredits.userId))
        .where(
          and(
            isNotNull(subscriptionCredits.refundRequestedAt),
            or(
              isNull(subscriptionCredits.refundedAt),
              lt(subscriptionCredits.refundedAt, subscriptionCredits.refundRequestedAt),
            ),
          ),
        )
        .orderBy(asc(subscriptionCredits.refundRequestedAt));
      return found;
    },

    processingCheckouts: userId =>
      db
        .select()
        .from(subscriptionCheckouts)
        .where(and(eq(subscriptionCheckouts.userId, userId), eq(subscriptionCheckouts.status, 'processing')))
        .orderBy(desc(subscriptionCheckouts.createdAt)),

    activeOffers: async (now = new Date()) =>
      withServices(
        await db
          .select()
          .from(subscriptionOffers)
          .where(
            and(
              isNull(subscriptionOffers.retiredAt),
              or(isNull(subscriptionOffers.availableFrom), lte(subscriptionOffers.availableFrom, now)),
              or(isNull(subscriptionOffers.availableUntil), gt(subscriptionOffers.availableUntil, now)),
            ),
          )
          .orderBy(asc(subscriptionOffers.months), asc(subscriptionOffers.days)),
      ),

    async createOffer(input) {
      if (input.services.length === 0) throw new Error('An offer adds time to one service at least');
      return db.transaction(async tx => {
        const [made] = await tx
          .insert(subscriptionOffers)
          .values({
            id: input.id ?? randomUUID(),
            name: input.name,
            months: input.months,
            days: input.days,
            prices: { ...input.prices },
            availableFrom: input.availableFrom ?? null,
            availableUntil: input.availableUntil ?? null,
            createdBy: input.createdBy,
            providers: [...(input.providers ?? [])],
            providerRefs: input.providerRefs ?? {},
            introductory: input.introductory ?? false,
          })
          .returning();
        // An insert returns what it made.
        /* v8 ignore next */
        if (made === undefined) throw new Error('The offer was not made');
        const services = [...new Set(input.services)].sort();
        await tx.insert(offerServices).values(services.map(serviceId => ({ offerId: made.id, serviceId })));
        return { ...made, services };
      });
    },

    async retireOffer(id, now = new Date()) {
      const retired = await db
        .update(subscriptionOffers)
        .set({ retiredAt: now })
        .where(and(eq(subscriptionOffers.id, id), isNull(subscriptionOffers.retiredAt)))
        .returning();
      const [offer] = await withServices(retired);
      return offer;
    },
  };
}
