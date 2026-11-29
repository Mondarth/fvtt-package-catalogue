import { describe, expect, it } from 'vitest';

import { params } from '../../../src/params.js';
import { nextName, savedQuery } from '../../../src/lib/server/saved-filters.js';

describe('a new saved filter’s name', () => {
  const nameOf = (number: number) => `Saved Filter ${String(number)}`;

  it('is numbered with the least number not in use', () => {
    expect(nextName([], nameOf)).toBe('Saved Filter 1');
    expect(nextName(['Saved Filter 1', 'Saved Filter 2'], nameOf)).toBe('Saved Filter 3');
    // Renamed or deleted, its number is free again.
    expect(nextName(['Saved Filter 2', 'Dice'], nameOf)).toBe('Saved Filter 1');
    expect(nextName(['Saved Filter 1', 'Saved Filter 3'], nameOf)).toBe('Saved Filter 2');
  });
});

describe('a saved filter’s query', () => {
  it('is the search and filters, as the home page writes them, without what is no filter', () => {
    expect(savedQuery('tag=sheets&q=+dice+&page=3&other=1&core-min=v12')).toBe('q=dice&tag=sheets');
    expect(savedQuery('')).toBe('');
  });
});

describe('a row’s id, in a route', () => {
  it('is a whole number from 1, no larger than an integer', async () => {
    const read = async (id: string) => {
      const result = await params.id['~standard'].validate(id);
      return 'value' in result ? result.value : undefined;
    };
    for (const id of ['1', '42', '2147483647']) expect(await read(id)).toBe(Number(id));
    for (const id of ['0', '01', '-1', '1.5', 'abc', '', '2147483648', '99999999999'])
      expect(await read(id)).toBeUndefined();
  });
});
