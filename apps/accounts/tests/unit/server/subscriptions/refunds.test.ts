import { describe, expect, it } from 'vitest';

import {
  CANCELLATION_DAYS,
  suggestedRefund,
  withinCancellation,
} from '../../../../src/lib/server/subscriptions/refunds.js';
import { daysRefunded } from '../../../../src/lib/server/subscriptions/store.js';

const NOW = new Date('2026-11-22T00:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const days = (n: number) => new Date(NOW.getTime() + n * DAY);
const credit = (more: Partial<Parameters<typeof suggestedRefund>[0]> = {}) => ({
  startsAt: days(-10),
  months: 0,
  days: 30,
  amountPaid: 3000,
  refundedAmount: 0,
  ...more,
});

describe('the refund a purchase is owed', () => {
  it('is the share of what was paid that the days not yet used are, counted from its own start', () => {
    expect(suggestedRefund(credit(), NOW)).toEqual({ amount: 2000, days: 20, of: 30 });
  });

  it('is all of it for time that has not started, as time bought on to the end of a running subscription', () => {
    // Bought now, after six months still to run: none of it is used, within 14 days of buying or not.
    expect(suggestedRefund(credit({ startsAt: days(180) }), NOW)).toEqual({ amount: 3000, days: 30, of: 30 });
  });

  it('is nothing once its time has passed, and less what was refunded of it already', () => {
    expect(suggestedRefund(credit({ startsAt: days(-40) }), NOW)).toEqual({ amount: 0, days: 0, of: 30 });
    expect(suggestedRefund(credit({ refundedAmount: 500 }), NOW)).toMatchObject({ amount: 1500 });
    expect(suggestedRefund(credit({ refundedAmount: 2500 }), NOW)).toMatchObject({ amount: 0 });
  });

  it('is none for time not paid for, nothing for a period of no days, and taken now by default', () => {
    expect(suggestedRefund(credit({ amountPaid: null }), NOW)).toBeUndefined();
    expect(suggestedRefund(credit({ days: 0 }), NOW)).toEqual({ amount: 0, days: 0, of: 0 });
    expect(suggestedRefund(credit({ startsAt: new Date(Date.now() + 1000 * DAY) }))).toMatchObject({ days: 30 });
  });
});

describe('the days a cancellation refunds at once', () => {
  it('are the 14 after buying, counted from when it was bought, not when its time starts', () => {
    expect(CANCELLATION_DAYS).toBe(14);
    expect(withinCancellation({ createdAt: days(-14) }, NOW)).toBe(true);
    expect(withinCancellation({ createdAt: new Date(days(-14).getTime() - 1) }, NOW)).toBe(false);
    expect(withinCancellation({ createdAt: new Date() })).toBe(true);
  });
});

describe('the days a refund takes back', () => {
  // A refund is suggested in whole minor units, rounded down: the days it takes back are exactly those it was suggested
  // for, not a day fewer for the pennies the rounding left, whatever the price and however long the purchase, while a
  // day is worth at least a minor unit (a year for £3.65 or more).
  it.each([
    [3600, 31],
    [3600, 30],
    [3590, 31],
    [999, 31],
    [3600, 365],
    [3600, 366],
    [365, 365],
  ])('are those a suggested refund was for: %i for %i days', (paid, of) => {
    const startsAt = new Date('2026-12-01T00:00:00Z');
    for (let used = 0; used <= of; used++) {
      const now = new Date(startsAt.getTime() + used * 24 * 60 * 60 * 1000 + 60_000);
      const owed = suggestedRefund({ startsAt, months: 0, days: of, amountPaid: paid, refundedAmount: 0 }, now);
      expect(daysRefunded(of, owed?.amount ?? 0, paid), `${String(used)} days used`).toBe(owed?.days);
    }
  });

  it('are none for nothing refunded, and all for all of it, or more', () => {
    expect(daysRefunded(31, 0, 3600)).toBe(0);
    expect(daysRefunded(365, 0, 1)).toBe(0);
    expect(daysRefunded(31, 3600, 3600)).toBe(31);
    expect(daysRefunded(31, 4000, 3600)).toBe(31);
  });
});
