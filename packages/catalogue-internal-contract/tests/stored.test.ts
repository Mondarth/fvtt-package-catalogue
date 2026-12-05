import { describe, expect, it } from 'vitest';

import { CATALOGUE_STORED } from '../src/index.js';

describe('what the catalogue keeps of a user', () => {
  it('names each row once, and each column once, as table.column', () => {
    const ids = CATALOGUE_STORED.map(item => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    const columns = CATALOGUE_STORED.flatMap(item => item.columns);
    expect(new Set(columns).size).toBe(columns.length);
    for (const column of columns) expect(column).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });
});
