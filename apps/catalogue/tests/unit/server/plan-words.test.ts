import { describe, expect, it } from 'vitest';

import { englishMessages } from '@mondarth/fvtt-resolver';

import { PLAN_POLICY, planPolicy, whyNotMessages } from '../../../src/lib/server/plan.js';

const plan = englishMessages;
const ASKED = 'Tidy 10.1.0';
const words = whyNotMessages(plan, ASKED);
const wanted = words.pin(ASKED);

describe('the words for why a version cannot be had', () => {
  it('say it is wanted, not pinned, and conclude it cannot be used', () => {
    expect(wanted).toBe('Tidy 10.1.0 is wanted');
    expect(words.pin('D&D 5e 5.1.10')).toBe('D&D 5e 5.1.10 is pinned');
    expect(words.failed).toBe('Tidy 10.1.0 cannot be used');
  });

  it('leave it out of the premises, which the heading above them names', () => {
    expect(words.because('a', wanted, 'c')).toBe('Because a, c.');
    expect(words.because(wanted, 'b', 'c')).toBe('Because b, c.');
    expect(words.because('a', 'b', 'c')).toBe('Because a and b, c.');
    expect(words.because(wanted, wanted, 'c')).toBe('C.');
    expect(words.andBecause(wanted, 'c', true)).toBe('So, c.');
    expect(words.andBecause(wanted, 'c', false)).toBe('C.');
    expect(words.andBecause('a', 'c', true)).toBe('So, because a, c.');
    expect(words.andBecauseBoth('a', wanted, 'c', true)).toBe('So, because a, c.');
    expect(words.andBecauseBoth(wanted, 'b', 'c', false)).toBe('And because b, c.');
    expect(words.andBecauseBoth('a', 'b', 'c', false)).toBe('And because a and b, c.');
    expect(words.andBecauseBoth(wanted, wanted, 'c', true)).toBe('So, c.');
    expect(words.andBecauseBoth(wanted, wanted, 'c', false)).toBe('C.');
  });
});

describe('the policy a plan is made by', () => {
  const core = [
    { version: '13.340', generation: 13, channel: 'testing' as const },
    { version: '13.351', generation: 13, channel: 'stable' as const },
  ];

  it("allows the stable builds of Foundry VTT, and those of the setup's own build's channel", () => {
    expect(planPolicy({ core }, '13.340')).toEqual({ ...PLAN_POLICY, coreChannels: ['stable', 'testing'] });
    expect(planPolicy({ core }, '13.351')).toEqual({ ...PLAN_POLICY, coreChannels: ['stable'] });
  });

  it('allows only the stable builds for a setup with no build, or one the catalogue does not know', () => {
    expect(planPolicy({ core }, null).coreChannels).toEqual(['stable']);
    expect(planPolicy({ core }, '12.999').coreChannels).toEqual(['stable']);
  });
});
