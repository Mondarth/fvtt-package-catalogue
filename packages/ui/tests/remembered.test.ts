import { afterEach, describe, expect, it, vi } from 'vitest';

import { isBoolean, isNumber, recall, remember } from '../src/remembered.js';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('what a layout remembers', () => {
  it('is kept under its key, apart from the applications’ own, and read back when it is what is wanted', () => {
    remember('catalogue:drawer:width', 360);
    expect(localStorage.getItem('mdr:catalogue:drawer:width')).toBe('360');
    expect(recall('catalogue:drawer:width', isNumber)).toBe(360);
    // Read as another kind, it is not what is wanted.
    expect(recall('catalogue:drawer:width', isBoolean)).toBeUndefined();
    expect(recall('nothing', isNumber)).toBeUndefined();
  });

  it('is nothing where storage holds what is not JSON, or cannot be read or written', () => {
    localStorage.setItem('mdr:broken', '{');
    expect(recall('broken', isNumber)).toBeUndefined();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Quota exceeded');
    });
    expect(() => {
      remember('full', 1);
    }).not.toThrow();
  });

  it('takes finite numbers and booleans alone', () => {
    expect([1, 0.5, Number.NaN, Number.POSITIVE_INFINITY, '1'].map(isNumber)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
    expect([true, false, 'true', 0].map(isBoolean)).toEqual([true, true, false, false]);
  });
});
