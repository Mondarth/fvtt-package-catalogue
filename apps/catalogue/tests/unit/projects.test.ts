import { describe, expect, it } from 'vitest';

import { worksWith } from '../../src/lib/projects.js';

describe('whether a module works with a game system', () => {
  const DND = { id: 'dnd5e', version: '5.1.10' };

  it('does, if what it is for is not known, or it is for no system in particular', () => {
    expect(worksWith(undefined, DND)).toBe(true);
    expect(worksWith([], DND)).toBe(true);
  });

  it('does not, if it is for others only', () => {
    expect(worksWith([{ id: 'pf2e', minimum: null, maximum: null }], DND)).toBe(false);
  });

  it('does, if it is for the system at versions that admit it, and not otherwise', () => {
    expect(worksWith([{ id: 'dnd5e', minimum: null, maximum: null }], DND)).toBe(true);
    expect(worksWith([{ id: 'dnd5e', minimum: '', maximum: '' }], DND)).toBe(true);
    expect(worksWith([{ id: 'dnd5e', minimum: '5', maximum: '5.2' }], DND)).toBe(true);
    expect(worksWith([{ id: 'dnd5e', minimum: '5.2', maximum: null }], DND)).toBe(false);
    expect(worksWith([{ id: 'dnd5e', minimum: null, maximum: '4' }], DND)).toBe(false);
  });
});
