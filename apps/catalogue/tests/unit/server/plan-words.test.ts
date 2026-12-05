import { describe, expect, it } from 'vitest';

import { explanationLines, planMessages, whyNotMessages } from '../../../src/lib/server/plan.js';

const plan = planMessages(key => key.slice(key.indexOf(':') + 1).toUpperCase());
const ASKED = 'Tidy 10.1.0';
const words = whyNotMessages(plan, ASKED);
const wanted = words.pin(ASKED);

describe("a plan's words", () => {
  it("say the game system is the world's", () => {
    expect(plan.worldSystem('D&D 5e 5.1.10')).toBe('the world’s system is D&D 5e 5.1.10');
    expect(plan.name('system:dnd5e')).toBe('DND5E');
  });
});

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

describe("an explanation's lines", () => {
  it('are numbered only where a later one refers back', () => {
    expect(
      explanationLines(
        [{ text: 'One.', number: 1 }, { text: 'Two.' }, { text: 'Because of one (1), three.', number: 2 }],
        plan,
      ),
    ).toEqual(['One. (1)', 'Two.', 'Because of one (1), three.']);
  });
});
