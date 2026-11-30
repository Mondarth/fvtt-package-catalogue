import { describe, expect, it } from 'vitest';

import { systemFit } from '../../src/lib/projects.js';

describe('how a module fits a game system', () => {
  const DND = { id: 'dnd5e', version: '5.1.10' };

  it('fits, if what it is for is not known, or it is for no system in particular', () => {
    expect(systemFit(undefined, DND)).toBe('fits');
    expect(systemFit([], DND)).toBe('fits');
  });

  it('is for another system, if it is for others only', () => {
    expect(systemFit([{ id: 'pf2e', minimum: null, maximum: null }], DND)).toBe('other-system');
  });

  it('fits, if it is for the system at versions that admit it, and is for other versions otherwise', () => {
    expect(systemFit([{ id: 'dnd5e', minimum: null, maximum: null }], DND)).toBe('fits');
    expect(systemFit([{ id: 'dnd5e', minimum: '', maximum: '' }], DND)).toBe('fits');
    expect(systemFit([{ id: 'dnd5e', minimum: '5', maximum: '5.2' }], DND)).toBe('fits');
    expect(systemFit([{ id: 'dnd5e', minimum: '5.2', maximum: null }], DND)).toBe('other-version');
    expect(systemFit([{ id: 'dnd5e', minimum: null, maximum: '4' }], DND)).toBe('other-version');
  });
});
