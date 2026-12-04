import { describe, expect, it } from 'vitest';

import { NO_FILTERS } from '../../../src/lib/browse.js';
import {
  browseIndex,
  buildIndex,
  INDEX_MAX_AGE,
  noteStars,
  PAGE_SIZE,
  plainText,
  releaseDetails,
  requiredModules,
  searchIndex,
} from '../../../src/lib/server/browse.js';
import { mockStore } from '../support/store.js';

import type { Release } from '@mondarth/fvtt-package-catalogue-contract';
import type { BrowseFilters } from '../../../src/lib/browse.js';
import type { ListedVersion } from '../../../src/lib/server/refresh.js';
import type { BrowseRelease, ListedEntry } from '../../../src/lib/server/store/types.js';

/** A version as the listing gives it. */
const listedVersion = (version: string, minimum: string | null, maximum: string | null = null): ListedVersion => ({
  version,
  minimum,
  maximum,
  verified: null,
  manifest: `https://example.com/${version}/module.json`,
  notes: null,
});

/** A package as the listing offers it. */
const listed = (id: string, more: Partial<ListedEntry> = {}): ListedEntry => ({
  ref: { type: 'module', id },
  listed: true,
  title: id,
  summary: null,
  author: null,
  url: null,
  tags: [],
  systems: [],
  premium: false,
  exclusive: false,
  latest: null,
  versions: [listedVersion('1.0.0', '12')],
  ...more,
});

/** A release held. */
const held = (id: string, version: string, more: Partial<BrowseRelease> = {}): BrowseRelease => ({
  package: { type: 'module', id },
  version,
  minimum: '13',
  verified: null,
  maximum: null,
  loaded: true,
  unlisted: false,
  systems: [],
  ...more,
});

const LISTING: ListedEntry[] = [
  listed('tidy5e-sheet', {
    title: 'Tidy 5e Sheets',
    summary: 'D&amp;D 5e <b>sheets</b>',
    author: 'kgar',
    tags: ['sheets', 'zero-ai'],
    systems: ['dnd5e'],
    versions: [listedVersion('9.8.4', '12', '12'), listedVersion('13.10.5', '13', '13')],
  }),
  listed('dice-so-nice', {
    title: 'Dice So Nice!',
    tags: ['dice', 'visuals'],
    versions: [listedVersion('5.2.1', '13'), listedVersion('4.6.0', '12', '12')],
  }),
  listed('midi-qol', {
    title: 'Midi Quality of Life Improvements',
    tags: ['automation', 'dice'],
    systems: ['dnd5e'],
    versions: [listedVersion('13.0.53', '13', '13')],
  }),
  listed('dnd5e', {
    ref: { type: 'system', id: 'dnd5e' },
    title: 'Dungeons & Dragons Fifth Edition',
    versions: [listedVersion('5.2.4', '13'), listedVersion('4.4.4', '12', '12')],
  }),
  listed('pf2e', { ref: { type: 'system', id: 'pf2e' }, title: '(Pathfinder) Second Edition' }),
  // What the listing may come to offer, as worlds, is not browsed.
  listed('a-world', { ref: { type: 'world', id: 'a-world' } }),
];

const HELD: BrowseRelease[] = [
  // Midi's releases read from their manifests, one for dnd5e 4 and one for dnd5e 5; one only listed.
  held('midi-qol', '13.0.53', { systems: [{ id: 'dnd5e', minimum: '5.0.0', maximum: '5.3.99' }] }),
  held('midi-qol', '12.4.64', {
    minimum: '12',
    maximum: '12',
    systems: [{ id: 'dnd5e', minimum: '4.0.0', maximum: '4.99' }],
  }),
  held('midi-qol', '11.0.0', { minimum: '11', maximum: '11', loaded: false }),
  // A listed release adds no more to a version the listing gives.
  held('dice-so-nice', '5.2.1', { minimum: '99', loaded: false }),
];

const index = buildIndex(LISTING, HELD, [13, 12, 14, 13]);
const ids = (filters: Partial<BrowseFilters>, page = 1) =>
  searchIndex(index, { ...NO_FILTERS, ...filters }, page).entries.map(entry => entry.id);
const versionsOf = (id: string, filters: Partial<BrowseFilters>) =>
  searchIndex(index, { ...NO_FILTERS, ...filters }, 1).entries.find(entry => entry.id === id)?.versions;

describe('the listing’s text', () => {
  it('is read as plain text', () => {
    expect(plainText('D&amp;D 5e <b>sheets</b> &#8212; &#x41;&quot;&nbsp;&bogus; &#0;  ')).toBe(
      'D&D 5e sheets — A" &bogus; &#0;',
    );
  });
});

describe('the index', () => {
  it('has the modules and systems the listing offers, by title, punctuation aside, as plain text', () => {
    expect(index.packages.map(pkg => pkg.entry.id)).toEqual([
      'dice-so-nice',
      'dnd5e',
      'midi-qol',
      'pf2e',
      'tidy5e-sheet',
    ]);
    expect(index.byKey.get('module:tidy5e-sheet')?.entry).toEqual({
      type: 'module',
      id: 'tidy5e-sheet',
      title: 'Tidy 5e Sheets',
      author: 'kgar',
      summary: 'D&D 5e sheets',
      tags: ['sheets', 'zero-ai'],
      premium: false,
      listed: true,
      stars: 0,
    });
  });

  it('sorts titles from their first letter or digit, whatever comes before it', () => {
    const sorted = buildIndex(
      [
        listed('wheel', { title: '☯ Wheel Of Destiny' }),
        listed('timeline', { title: '⏳ Timeline Builder' }),
        listed('alpha', { title: 'alpha' }),
        listed('stars', { title: '★★★' }),
      ],
      [],
      [],
    );
    expect(sorted.packages.map(pkg => pkg.entry.id)).toEqual(['stars', 'alpha', 'timeline', 'wheel']);
  });

  // A package Foundry VTT's listing does not have, public as its own manifest is on a public forge, as EMMA's module.
  it('browses one the listing does not have, marked so, its versions the releases held', () => {
    const unlisted = buildIndex(
      [listed('emma', { title: 'EMMA', author: 'Ulenar of Mondarth', versions: [], listed: false })],
      [held('emma', '0.16.0'), held('emma', '0.15.0')],
      [13],
    );
    const results = searchIndex(unlisted, { ...NO_FILTERS, query: 'ulenar' }, 1);
    expect(results.entries).toMatchObject([{ id: 'emma', listed: false, versions: ['0.16.0', '0.15.0'] }]);
  });

  it('names a package by its ID when the listing gives no title, and gives no author or summary it has not', () => {
    const [pkg] = buildIndex([listed('untitled', { title: null, summary: '  ', author: '<i></i>' })], [], []).packages;
    expect(pkg?.entry).toMatchObject({ title: 'untitled', summary: null, author: null });
  });

  it('has each package’s versions from the listing and those held, newest first', () => {
    expect(index.byKey.get('module:midi-qol')?.versions.map(version => version.version)).toEqual([
      '13.0.53',
      '12.4.64',
      '11.0.0',
    ]);
    // The listing’s version is kept over a release only listed.
    expect(versionsOf('dice-so-nice', { coreMin: '13' })).toEqual(['5.2.1']);
  });

  it('offers the generations, the game systems and the tags, the most used first', () => {
    expect(index.options).toEqual({
      generations: [14, 13, 12],
      systems: [
        { id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' },
        { id: 'pf2e', title: '(Pathfinder) Second Edition' },
      ],
      tags: [
        { id: 'dice', count: 2 },
        { id: 'automation', count: 1 },
        { id: 'sheets', count: 1 },
        { id: 'visuals', count: 1 },
        { id: 'zero-ai', count: 1 },
      ],
    });
  });
});

describe('a search', () => {
  it('finds everything, by title, with no search and no filters', () => {
    const results = searchIndex(index, NO_FILTERS, 1);
    expect(results).toMatchObject({ total: 5, page: 1, pages: 1 });
    expect(results.entries[0]).toEqual({
      type: 'module',
      id: 'dice-so-nice',
      title: 'Dice So Nice!',
      author: null,
      summary: null,
      tags: ['dice', 'visuals'],
      premium: false,
      listed: true,
      stars: 0,
      versions: ['5.2.1', '4.6.0'],
    });
    // None for the user signed in: the routes say which they starred.
    expect(results.starred).toBeNull();
  });

  it('puts the most starred first, if asked, as many as found, the rest in their order', () => {
    const starred = buildIndex(
      LISTING,
      HELD,
      [13, 12, 14, 13],
      new Map([
        ['module:midi-qol', 3],
        ['system:dnd5e', 7],
        ['module:tidy5e-sheet', 3],
      ]),
    );
    const order = (filters: Partial<BrowseFilters>) =>
      searchIndex(starred, { ...NO_FILTERS, ...filters }, 1).entries.map(entry => [entry.id, entry.stars]);
    const relevance = order({});
    const byStars = order({ sort: 'stars' });
    expect(byStars.slice(0, 3)).toEqual([
      ['dnd5e', 7],
      // Of as many stars, as they were.
      ...relevance.filter(([, stars]) => stars === 3),
    ]);
    expect(byStars.slice(3)).toEqual(relevance.filter(([, stars]) => stars === 0));
  });

  it('finds every word, in the ID, title, author or summary, what it names first', () => {
    expect(ids({ query: 'KGAR sheets' })).toEqual(['tidy5e-sheet']);
    expect(ids({ query: 'e' })).toEqual(['dice-so-nice', 'dnd5e', 'midi-qol', 'pf2e', 'tidy5e-sheet']);
    // Its ID or title, then a title that starts with it, then one that has it, then the rest.
    expect(ids({ query: 'dnd5e' })).toEqual(['dnd5e']);
    const ranked = buildIndex(
      [
        listed('alpha', { title: 'Alpha dice' }),
        listed('beta', { title: 'Beta', summary: 'Rolls dice' }),
        listed('tray', { title: 'Dice tray' }),
        listed('dice', { title: 'Rollers' }),
      ],
      [],
      [],
    );
    expect(searchIndex(ranked, { ...NO_FILTERS, query: 'dice' }, 1).entries.map(entry => entry.id)).toEqual([
      'dice',
      'tray',
      'alpha',
      'beta',
    ]);
  });

  it('keeps one type of package', () => {
    expect(ids({ type: 'system' })).toEqual(['dnd5e', 'pf2e']);
    expect(ids({ type: 'module' })).toEqual(['dice-so-nice', 'midi-qol', 'tidy5e-sheet']);
  });

  it('keeps packages with any of the tags, or all', () => {
    expect(ids({ tags: ['sheets', 'automation'] })).toEqual(['midi-qol', 'tidy5e-sheet']);
    expect(ids({ tags: ['dice', 'automation'], tagMatch: 'all' })).toEqual(['midi-qol']);
  });

  it('keeps the versions that work with Foundry VTT’s, a generation being all its builds', () => {
    expect(versionsOf('tidy5e-sheet', { coreMin: '13' })).toEqual(['13.10.5']);
    expect(versionsOf('tidy5e-sheet', { coreMax: '12.343' })).toEqual(['9.8.4']);
    expect(versionsOf('midi-qol', { coreMin: '12', coreMax: '12' })).toEqual(['12.4.64']);
    // With none that does, the package is left out; one that declares no maximum works with what comes.
    expect(ids({ coreMin: '14' })).toEqual(['dice-so-nice', 'dnd5e', 'midi-qol', 'pf2e']);
    expect(versionsOf('midi-qol', { coreMin: '14' })).toEqual(['13.0.53']);
  });

  it('keeps, for a game system, the modules that declare it, and the system itself', () => {
    expect(ids({ system: 'DND5E' })).toEqual(['dnd5e', 'midi-qol', 'tidy5e-sheet']);
    // A release only listed is kept by the listing’s systems, its versions of them not known.
    expect(versionsOf('midi-qol', { system: 'dnd5e' })).toEqual(['13.0.53', '12.4.64', '11.0.0']);
    expect(ids({ system: 'pf2e' })).toEqual(['pf2e']);
  });

  it('keeps the versions that work with the game system’s chosen, or whose versions of it are not known', () => {
    expect(versionsOf('midi-qol', { system: 'dnd5e', systemMin: '5' })).toEqual(['13.0.53', '11.0.0']);
    expect(versionsOf('midi-qol', { system: 'dnd5e', systemMax: '4' })).toEqual(['12.4.64', '11.0.0']);
    expect(versionsOf('tidy5e-sheet', { system: 'dnd5e', systemMin: '9' })).toEqual(['13.10.5', '9.8.4']);
    // The system itself, by its own versions.
    expect(versionsOf('dnd5e', { system: 'dnd5e', systemMin: '5', systemMax: '5' })).toEqual(['5.2.4']);
    // System versions without a system filter nothing.
    expect(ids({ systemMin: '99' })).toHaveLength(5);
  });

  it('keeps a release whose declared versions of the system cannot be read', () => {
    const odd = buildIndex(
      [listed('odd', { versions: [] })],
      [held('odd', '1.0.0', { systems: [{ id: 'dnd5e', minimum: 'latest', maximum: null }] })],
      [],
    );
    expect(searchIndex(odd, { ...NO_FILTERS, system: 'dnd5e', systemMin: '5' }, 1).total).toBe(1);
    expect(searchIndex(odd, { ...NO_FILTERS, system: 'pf2e' }, 1).total).toBe(0);
  });

  it('is shown a page at a time, a page past the last showing the last', () => {
    const many = buildIndex(
      Array.from({ length: PAGE_SIZE + 3 }, (_, n) => listed(`module-${String(n).padStart(2, '0')}`)),
      [],
      [],
    );
    expect(searchIndex(many, NO_FILTERS, 1)).toMatchObject({ total: PAGE_SIZE + 3, page: 1, pages: 2 });
    expect(searchIndex(many, NO_FILTERS, 1).entries).toHaveLength(PAGE_SIZE);
    const last = searchIndex(many, NO_FILTERS, 9);
    expect(last).toMatchObject({ page: 2, pages: 2 });
    expect(last.entries.map(entry => entry.id)).toEqual(['module-25', 'module-26', 'module-27']);
    expect(searchIndex(many, { ...NO_FILTERS, query: 'nothing' }, 1)).toEqual({
      entries: [],
      total: 0,
      page: 1,
      pages: 1,
      starred: null,
    });
  });
});

describe('the index, as kept', () => {
  it('is made once for a while, then again', async () => {
    const store = mockStore();
    store.listing.mockResolvedValue(LISTING);
    store.coreReleases.mockResolvedValue([{ version: '13.351', generation: 13, channel: 'stable' }]);
    store.starCounts.mockResolvedValue(new Map([['module:midi-qol', 2]]));
    const first = await browseIndex(store, 1000);
    // With each package's stars, as they were when it was made.
    expect(first.byKey.get('module:midi-qol')?.entry.stars).toBe(2);
    expect(await browseIndex(store, 1000 + INDEX_MAX_AGE - 1)).toBe(first);
    expect(store.listing).toHaveBeenCalledTimes(1);
    expect(first.options.generations).toEqual([13]);
    expect(await browseIndex(store, 1000 + INDEX_MAX_AGE)).not.toBe(first);
    expect(store.listing).toHaveBeenCalledTimes(2);
  });

  it('is not forgotten for one made before it that failed after it was made', async () => {
    const store = mockStore();
    let fail: (error: Error) => void = () => undefined;
    store.listing.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    const stale = browseIndex(store, 0);
    const fresh = await browseIndex(store, INDEX_MAX_AGE);
    fail(new Error('Too slow'));
    await expect(stale).rejects.toThrow('Too slow');
    expect(await browseIndex(store, INDEX_MAX_AGE + 1)).toBe(fresh);
  });

  // Regression: "Most starred" ordered by the index's counts, a minute old, so a package the user had just starred did
  // not move up for them until the index was made again.
  it('counts a star at once, as it is given or taken back, so that the most starred are ordered by it', async () => {
    const store = mockStore();
    store.listing.mockResolvedValue(LISTING);
    store.starCounts.mockResolvedValue(new Map([['module:midi-qol', 2]]));
    const kept = await browseIndex(store, 5000);
    noteStars(store, { type: 'module', id: 'tidy5e-sheet' }, 3);
    await Promise.resolve();
    const now = await browseIndex(store, 5001);
    expect(now.byKey.get('module:tidy5e-sheet')?.entry.stars).toBe(3);
    expect(
      searchIndex(now, { ...NO_FILTERS, sort: 'stars' }, 1)
        .entries.map(entry => entry.id)
        .slice(0, 2),
    ).toEqual(['tidy5e-sheet', 'midi-qol']);
    // The same index, its count changed: made again, it is the store's.
    expect(now).toBe(kept);
    // One the index does not hold is not added.
    noteStars(store, { type: 'module', id: 'unheard-of' }, 9);
    await Promise.resolve();
    expect((await browseIndex(store, 5002)).byKey.has('module:unheard-of')).toBe(false);
  });

  it('counts a star given while the index was being made, once it is', async () => {
    const store = mockStore();
    let release: (listing: ListedEntry[]) => void = () => undefined;
    store.listing.mockReturnValueOnce(
      new Promise(resolve => {
        release = resolve;
      }),
    );
    const making = browseIndex(store, 9000);
    // Read before the star was saved: it does not count it.
    noteStars(store, { type: 'module', id: 'midi-qol' }, 1);
    release(LISTING);
    expect((await making).byKey.get('module:midi-qol')?.entry.stars).toBe(1);
  });

  it('counts no star in an index that could not be made', async () => {
    const store = mockStore();
    store.listing.mockRejectedValueOnce(new Error('No database'));
    const failing = browseIndex(store, 0);
    noteStars(store, { type: 'module', id: 'midi-qol' }, 1);
    await expect(failing).rejects.toThrow('No database');
  });

  it('counts no star where no index is kept', () => {
    expect(() => {
      noteStars(mockStore(), { type: 'module', id: 'midi-qol' }, 1);
    }).not.toThrow();
  });

  it('is not kept when it could not be made', async () => {
    const store = mockStore();
    store.listing.mockRejectedValueOnce(new Error('No database'));
    await expect(browseIndex(store, 0)).rejects.toThrow('No database');
    expect((await browseIndex(store, 1)).packages).toEqual([]);
  });
});

describe('a release’s details', () => {
  const MIDI = { type: 'module', id: 'midi-qol' } as const;
  const release: Release = {
    package: MIDI,
    version: '13.0.53',
    compatibility: { minimum: '13', verified: '13.351', maximum: '13' },
    relationships: {
      requires: [
        { package: { type: 'module', id: 'dice-so-nice' }, compatibility: { minimum: '5.0.0' } },
        { package: { type: 'module', id: 'socketlib' }, compatibility: {} },
      ],
      systems: [{ package: { type: 'system', id: 'dnd5e' }, compatibility: { minimum: '5.0.0', verified: '5.2.4' } }],
      conflicts: [],
      recommends: [],
    },
    manifest: 'https://example.com/latest/module.json',
    download: 'https://example.com/13.0.53/module.zip',
    protected: false,
    origin: 'https://example.com/latest/module.json',
    detail: 'loaded',
  };

  it('are its manifest’s, when the catalogue has read it, its packages titled', async () => {
    const store = mockStore();
    store.releasesOf.mockResolvedValue({ releases: [release], asOf: null, unavailable: null });
    expect(await releaseDetails(store, index, MIDI, '13.0.53')).toEqual({
      version: '13.0.53',
      compatibility: { minimum: '13', verified: '13.351', maximum: '13' },
      systems: [
        {
          type: 'system',
          id: 'dnd5e',
          title: 'Dungeons & Dragons Fifth Edition',
          minimum: '5.0.0',
          verified: '5.2.4',
          maximum: null,
        },
      ],
      requires: [
        { type: 'module', id: 'dice-so-nice', title: 'Dice So Nice!', minimum: '5.0.0', verified: null, maximum: null },
        { type: 'module', id: 'socketlib', title: null, minimum: null, verified: null, maximum: null },
      ],
      manifest: 'https://example.com/latest/module.json',
      download: 'https://example.com/13.0.53/module.zip',
      notes: null,
      url: null,
      declared: true,
      crawling: false,
    });
    expect(store.requestCrawl).not.toHaveBeenCalled();
  });

  it('give its own manifest, if it has one, and the listing’s, if the release gives none', async () => {
    const store = mockStore();
    const bare = Object.fromEntries(
      Object.entries(release).filter(([key]) => key !== 'manifest' && key !== 'download'),
    ) as Release;
    store.releasesOf.mockResolvedValue({
      releases: [{ ...bare, versionManifest: 'https://example.com/13.0.53/module.json' }],
      asOf: null,
      unavailable: null,
    });
    expect(await releaseDetails(store, index, MIDI, '13.0.53')).toMatchObject({
      manifest: 'https://example.com/13.0.53/module.json',
      download: null,
    });
    // A release that declares no Foundry VTT versions works with any.
    store.releasesOf.mockResolvedValue({ releases: [{ ...bare, compatibility: {} }], asOf: null, unavailable: null });
    expect(await releaseDetails(store, index, MIDI, '13.0.53')).toMatchObject({
      manifest: 'https://example.com/13.0.53/module.json',
      compatibility: { minimum: null, verified: null, maximum: null },
    });
  });

  it('are the listing’s for a package never crawled, which it is asked to be', async () => {
    const store = mockStore();
    const tidy = { type: 'module', id: 'tidy5e-sheet' } as const;
    expect(await releaseDetails(store, index, tidy, '13.10.5')).toEqual({
      version: '13.10.5',
      compatibility: { minimum: '13', verified: null, maximum: '13' },
      systems: [
        {
          type: 'system',
          id: 'dnd5e',
          title: 'Dungeons & Dragons Fifth Edition',
          minimum: null,
          verified: null,
          maximum: null,
        },
      ],
      requires: [],
      manifest: 'https://example.com/13.10.5/module.json',
      download: null,
      notes: null,
      url: null,
      declared: false,
      crawling: true,
    });
    expect(store.requestCrawl).toHaveBeenCalledWith([{ package: tidy, reason: 'request' }]);
  });

  it('are the listing’s, and nothing is waited for, for a version a crawl could not read', async () => {
    const store = mockStore();
    store.releasesOf.mockResolvedValue({ releases: [release], asOf: null, unavailable: null });
    const details = await releaseDetails(store, index, MIDI, '11.0.0');
    expect(details).toMatchObject({
      compatibility: { minimum: '11', verified: null, maximum: '11' },
      systems: [{ id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' }],
      manifest: null,
      declared: false,
      crawling: false,
    });
    expect(store.requestCrawl).not.toHaveBeenCalled();
  });

  it('name a game system the catalogue has no title of by its ID', async () => {
    const odd = buildIndex([listed('odd', { systems: ['homebrew'] })], [], []);
    const details = await releaseDetails(mockStore(), odd, { type: 'module', id: 'odd' }, '1.0.0');
    expect(details?.systems).toEqual([
      { type: 'system', id: 'homebrew', title: null, minimum: null, verified: null, maximum: null },
    ]);
  });

  it('are none for a package or a version the catalogue does not know', async () => {
    const store = mockStore();
    expect(await releaseDetails(store, index, { type: 'module', id: 'nothing' }, '1.0.0')).toBeUndefined();
    expect(await releaseDetails(store, index, MIDI, '0.0.1')).toBeUndefined();
    expect(store.releasesOf).not.toHaveBeenCalled();
  });
});

describe('the modules a release needs', () => {
  /** A release, read from its manifest, needing these. */
  const needing = (id: string, version: string, requires: Release['relationships']['requires']): Release => ({
    package: { type: 'module', id },
    version,
    compatibility: {},
    relationships: { requires, systems: [], conflicts: [], recommends: [] },
    protected: false,
    origin: 'https://example.com/module.json',
    detail: 'loaded',
  });
  const need = (id: string, minimum?: string, type: 'module' | 'system' = 'module') => ({
    package: { type, id },
    compatibility: minimum === undefined ? {} : { minimum },
  });

  const needs = buildIndex(
    [
      listed('midi-qol', { versions: [listedVersion('13.0.53', '13')] }),
      listed('lib-wrapper', {
        title: 'libWrapper',
        versions: [listedVersion('1.12.0', '12'), listedVersion('1.11.0', '12')],
      }),
      listed('socketlib', { versions: [listedVersion('1.1.0', '12')] }),
      listed('dae', { versions: [listedVersion('13.0.10', '13')] }),
    ],
    [],
    [],
  );

  it('are those it declares, and those they declare, each at the newest version the need admits', async () => {
    const store = mockStore();
    store.releasesOf.mockImplementation(ref =>
      Promise.resolve(
        ref.id === 'midi-qol'
          ? {
              releases: [
                needing('midi-qol', '13.0.53', [
                  need('lib-wrapper', '1.12.0'),
                  need('dae'),
                  need('dnd5e', undefined, 'system'),
                ]),
              ],
              asOf: null,
              unavailable: null,
            }
          : ref.id === 'dae'
            ? {
                releases: [needing('dae', '13.0.10', [need('socketlib'), need('lib-wrapper'), need('unlisted')])],
                asOf: null,
                unavailable: null,
              }
            : undefined,
      ),
    );
    expect(await requiredModules(store, needs, { type: 'module', id: 'midi-qol' }, '13.0.53')).toEqual([
      { id: 'lib-wrapper', title: 'libWrapper', version: '1.12.0' },
      { id: 'dae', title: 'dae', version: '13.0.10' },
      { id: 'socketlib', title: 'socketlib', version: '1.1.0' },
    ]);
  });

  it('are none of a release not read from its manifest, and none of no version the need admits', async () => {
    const store = mockStore();
    expect(await requiredModules(store, needs, { type: 'module', id: 'midi-qol' }, '13.0.53')).toEqual([]);
    store.releasesOf.mockResolvedValue({
      releases: [needing('midi-qol', '13.0.53', [need('lib-wrapper', '9.0.0')])],
      asOf: null,
      unavailable: null,
    });
    expect(await requiredModules(store, needs, { type: 'module', id: 'midi-qol' }, '13.0.53')).toEqual([]);
  });

  it('are no more than its most', async () => {
    const many = Array.from({ length: 60 }, (_, n) => `module-${String(n)}`);
    const index = buildIndex(
      many.map(id => listed(id)),
      [],
      [],
    );
    const store = mockStore();
    store.releasesOf.mockResolvedValue({
      releases: [
        needing(
          'module-0',
          '1.0.0',
          many.slice(1).map(id => need(id)),
        ),
      ],
      asOf: null,
      unavailable: null,
    });
    expect(await requiredModules(store, index, { type: 'module', id: 'module-0' }, '1.0.0')).toHaveLength(50);
  });
});
