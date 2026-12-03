import { describe, expect, it } from 'vitest';

import { adminQueryFields, adminQueryString } from '../../src/lib/admin.js';

describe("the admin packages page's query", () => {
  it('gives the search and filters given, and the page past the first', () => {
    const query = { search: 'emma & co', visibility: 'public', set: '' };
    expect(adminQueryFields(query)).toEqual([
      ['q', 'emma & co'],
      ['visibility', 'public'],
    ]);
    expect(adminQueryString(query, 1)).toBe('q=emma+%26+co&visibility=public');
    expect(adminQueryString(query, 3)).toBe('q=emma+%26+co&visibility=public&page=3');
    expect(adminQueryString({ search: '', visibility: '', set: '' }, 1)).toBe('');
  });
});
