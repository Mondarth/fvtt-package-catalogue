import { describe, expect, it } from 'vitest';

import {
  compatibilityText,
  filterProblems,
  filtersQuery,
  NO_FILTERS,
  readFilters,
  readPage,
  tagName,
} from '../../src/lib/browse.js';

describe('the search and filters in the URL', () => {
  it('are read, trimmed, with tags lower-cased, unique and sorted', () => {
    const params = new URLSearchParams(
      'q=+dice+&type=module&core-min=012&core-max=13.0351&system=dnd5e&system-min=5.0.0&system-max=5.x&tag=Sheets&tag=dice&tag=sheets&tag=+',
    );
    expect(readFilters(params)).toEqual({
      query: 'dice',
      type: 'module',
      coreMin: '12',
      coreMax: '13.351',
      system: 'dnd5e',
      systemMin: '5.0.0',
      systemMax: '5.x',
      tags: ['dice', 'sheets'],
      tagMatch: 'any',
      sort: 'relevance',
    });
  });

  it('order by relevance, unless the most starred first is asked for', () => {
    expect(readFilters(new URLSearchParams('sort=stars')).sort).toBe('stars');
    expect(readFilters(new URLSearchParams('sort=newest')).sort).toBe('relevance');
    expect(filtersQuery({ ...NO_FILTERS, query: 'dice', sort: 'stars' })).toBe('q=dice&sort=stars');
    // Relevance is the default, and goes without saying.
    expect(filtersQuery({ ...NO_FILTERS, sort: 'relevance' })).toBe('');
  });

  it('match any of the tags, unless all are asked for', () => {
    expect(readFilters(new URLSearchParams('tag=dice&tag-match=all')).tagMatch).toBe('all');
    expect(readFilters(new URLSearchParams('tag=dice&tag-match=any')).tagMatch).toBe('any');
    expect(readFilters(new URLSearchParams('tag=dice&tag-match=both')).tagMatch).toBe('any');
    expect(filtersQuery({ ...NO_FILTERS, tags: ['dice'], tagMatch: 'all' })).toBe('tag=dice&tag-match=all');
    expect(filtersQuery({ ...NO_FILTERS, tags: ['dice'] })).toBe('tag=dice');
  });

  it('leave out what is not a filter', () => {
    const params = new URLSearchParams({
      q: 'x'.repeat(101),
      type: 'world',
      'core-min': 'v12',
      'core-max': '1234',
      other: '1',
    });
    expect(readFilters(params)).toEqual(NO_FILTERS);
    expect(readFilters(new URLSearchParams())).toEqual(NO_FILTERS);
  });

  it('are written back, leaving out what filters nothing, and read again as they were', () => {
    const filters = {
      ...NO_FILTERS,
      query: 'a b',
      type: 'system',
      coreMin: '12.343',
      tags: ['dice', 'sheets'],
    } as const;
    expect(filtersQuery(filters)).toBe('q=a+b&type=system&core-min=12.343&tag=dice&tag=sheets');
    expect(readFilters(new URLSearchParams(filtersQuery(filters)))).toEqual(filters);
    expect(filtersQuery(NO_FILTERS)).toBe('');
  });
});

describe('the page of the results in the URL', () => {
  it('is a page from 1, or else the first', () => {
    expect(readPage(new URLSearchParams('page=3'))).toBe(3);
    for (const page of ['', 'page=0', 'page=-1', 'page=two', 'page=1234567'])
      expect(readPage(new URLSearchParams(page))).toBe(1);
  });
});

describe('the problems with the filters', () => {
  it('are a range of Foundry VTT versions the wrong way round, a generation being all its builds', () => {
    const problems = (coreMin: string, coreMax: string) => filterProblems({ coreMin, coreMax });
    expect(problems('13', '12').coreMax).toMatch(/no older/);
    expect(problems('13.351', '13.300').coreMax).toMatch(/no older/);
    expect(problems('14', '13.351').coreMax).toMatch(/no older/);
    expect(problems('12', '12')).toEqual({});
    expect(problems('13.351', '13')).toEqual({});
    expect(problems('13', '13.100')).toEqual({});
    expect(problems('13.300', '13.351')).toEqual({});
    expect(problems('13', '')).toEqual({});
    expect(problems(' ', '9')).toEqual({});
  });

  it('are what is no Foundry VTT version', () => {
    const problems = filterProblems({ coreMin: 'v13', coreMax: '13.x' });
    expect(problems.coreMin).toMatch(/generation/);
    expect(problems.coreMax).toMatch(/generation/);
  });
});

describe('how things are said', () => {
  it('names the listing’s tags, and a tag it does not know as the listing does', () => {
    expect(tagName('zero-ai')).toBe('No AI');
    expect(tagName('something-new')).toBe('something-new');
  });

  it('says which versions a release works with', () => {
    const none = { minimum: null, verified: null, maximum: null };
    expect(compatibilityText({ minimum: '12', verified: '13.351', maximum: '13' })).toBe(
      '12 to 13, verified on 13.351',
    );
    expect(compatibilityText({ ...none, minimum: '12' })).toBe('12 or later');
    expect(compatibilityText({ ...none, maximum: '13' })).toBe('up to 13');
    expect(compatibilityText(none)).toBe('any version');
    expect(compatibilityText({ ...none, verified: '13' })).toBe('any version, verified on 13');
  });
});
