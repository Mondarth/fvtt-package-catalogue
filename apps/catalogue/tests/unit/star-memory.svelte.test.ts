import { describe, expect, it } from 'vitest';

import { starMemory } from '../../src/lib/star-memory.svelte.js';

const DICE = 'module:dice-so-nice';

describe('the stars remembered', () => {
  it('are as the page says, until the user stars a package', () => {
    const memory = starMemory();
    expect(memory.shown(DICE, 10, false)).toEqual({ count: 10, starred: false });
    expect(memory.shown(DICE, 10, null)).toEqual({ count: 10, starred: null });
  });

  it('keep the user’s star in the count, while the count they were given at is the same', () => {
    const memory = starMemory();
    memory.toggle(DICE, 10, false);
    // The page, asked again, with the index not yet counting it: theirs is still there.
    expect(memory.shown(DICE, 10, false)).toEqual({ count: 11, starred: true });
    // Taken back: the count it had, less theirs, as shown.
    memory.toggle(DICE, 10, false);
    expect(memory.shown(DICE, 10, true)).toEqual({ count: 10, starred: false });
  });

  it('give way to a new count, once the index has one, and are forgotten', () => {
    const memory = starMemory();
    memory.toggle(DICE, 10, false);
    // The index has caught up, with theirs and another's: as it says.
    expect(memory.shown(DICE, 12, true)).toEqual({ count: 12, starred: true });
    memory.settle(DICE, 12);
    // Back to what it was, it is no longer theirs to add to.
    expect(memory.shown(DICE, 10, false)).toEqual({ count: 10, starred: false });
    // One whose count is the same is kept.
    memory.toggle(DICE, 10, false);
    memory.settle(DICE, 10);
    expect(memory.shown(DICE, 10, false)).toEqual({ count: 11, starred: true });
  });

  it('never count below none, and are as they were when a star could not be saved', () => {
    const memory = starMemory();
    const { starred, undo } = memory.toggle(DICE, 0, true);
    // Taken back: the user's star is to be taken, from what the page says is theirs.
    expect(starred).toBe(false);
    expect(memory.shown(DICE, 0, true)).toEqual({ count: 0, starred: false });
    undo();
    expect(memory.shown(DICE, 0, true)).toEqual({ count: 0, starred: true });
    memory.toggle(DICE, 5, false);
    memory.toggle(DICE, 5, false).undo();
    expect(memory.shown(DICE, 5, false)).toEqual({ count: 6, starred: true });
  });
});
