import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import * as schema from '../../../../src/lib/server/db/schema.js';
import { crawlRequests, listings, packages, releases } from '../../../../src/lib/server/db/schema.js';
import { drizzleStore } from '../../../../src/lib/server/store/drizzle.js';
import { NO_DETAILS } from '../../support/index-entry.js';
import { testDatabase } from '../../support/pglite.js';

import type { CoreRelease, Release, SourceGap } from '@mondarth/fvtt-package-catalogue-contract';
import type { Database } from '../../../../src/lib/server/db/database.js';
import type { IndexEntry } from '../../../../src/lib/server/refresh.js';
import type { CatalogueStore } from '../../../../src/lib/server/store/types.js';

const MIDI = { type: 'module', id: 'midi-qol' } as const;

/** The stars of a listing none has starred. */
const NO_STARS = { total: 0, latest: null };

const loaded: Release = {
  package: MIDI,
  version: '13.0.4',
  compatibility: { minimum: '13', maximum: '13', verified: '13.351' },
  relationships: {
    requires: [
      {
        package: { type: 'module', id: 'lib-wrapper' },
        compatibility: { minimum: '1.12.0' },
        manifest: 'https://github.com/ruipin/fvtt-lib-wrapper/releases/latest/download/module.json',
        reason: 'Patches core functions',
      },
      { package: { type: 'module', id: 'socketlib' }, compatibility: {} },
    ],
    systems: [{ package: { type: 'system', id: 'dnd5e' }, compatibility: { minimum: '4.0.0', verified: '5.1.0' } }],
    conflicts: [{ package: { type: 'module', id: 'better-rolls' }, compatibility: { maximum: '1.0.0' } }],
    recommends: [{ package: { type: 'module', id: 'dae' }, compatibility: {} }],
  },
  manifest: 'https://gitlab.com/tposney/midi-qol/raw/v13/package/module.json',
  download: 'https://gitlab.com/tposney/midi-qol/-/raw/v13/package/midi-qol-v13.0.4.zip',
  versionManifest: 'https://gitlab.com/tposney/midi-qol/-/raw/v13.0.4/package/module.json',
  protected: false,
  origin: 'https://gitlab.com/tposney/midi-qol/raw/v13/package/module.json',
  detail: 'loaded',
  listing: { minimum: '13', verified: '13' },
};

const listed: Release = {
  package: MIDI,
  version: '13.0.5',
  compatibility: {},
  relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
  protected: true,
  origin: 'https://r2.foundryvtt.com/package-api-public/midi-qol.json',
  detail: 'listed',
  unlisted: true,
  loadFailed: true,
};

const at = new Date('2026-10-24T09:00:00.000Z');
const later = new Date('2026-10-24T10:00:00.000Z');

let store: CatalogueStore;
let db: Database;
let close: () => Promise<void>;

beforeEach(async () => {
  ({ db, close } = await testDatabase());
  store = drizzleStore(db);
});

afterEach(async () => {
  await close();
});

describe('drizzleStore', () => {
  it('answers a ping', async () => {
    await expect(store.ping()).resolves.toBeUndefined();
  });

  it('knows nothing at first', async () => {
    expect(await store.status()).toEqual({ packages: 0, releases: 0, asOf: null, consistency: null });
    expect(await store.releasesOf(MIDI)).toBeUndefined();
  });

  it('gives back the releases it saved, field for field', async () => {
    await store.saveReleases(MIDI, [loaded, listed], { source: 'foundry-index', at });
    expect(await store.releasesOf(MIDI)).toEqual({ releases: [loaded, listed], asOf: at, unavailable: null });
  });

  it('knows a package saved with no releases', async () => {
    await store.saveReleases(MIDI, [], { source: 'foundry-index', at });
    expect(await store.releasesOf(MIDI)).toEqual({ releases: [], asOf: at, unavailable: null });
  });

  it('replaces a release of a version it holds, relationships and all, and keeps the others', async () => {
    await store.saveReleases(MIDI, [loaded, listed], { source: 'foundry-index', at });
    const changed: Release = {
      ...loaded,
      compatibility: { minimum: '13' },
      relationships: { ...loaded.relationships, requires: [], conflicts: [] },
    };
    await store.saveReleases(MIDI, [changed], { source: 'gitlab', at: later });
    expect(await store.releasesOf(MIDI)).toEqual({ releases: [changed, listed], asOf: later, unavailable: null });
  });

  it('removes the versions it is told to, relationships and all, and only of that package', async () => {
    const dnd5e = { type: 'system', id: 'dnd5e' } as const;
    await store.saveReleases(MIDI, [loaded, listed], { source: 'foundry-index', at });
    await store.saveReleases(dnd5e, [{ ...listed, package: dnd5e }], { source: 'foundry-index', at });

    await store.saveReleases(MIDI, [], { source: 'crawl', at: later, remove: [listed.version, 'not-held'] });

    expect(await store.releasesOf(MIDI)).toEqual({ releases: [loaded], asOf: later, unavailable: null });
    expect((await store.releasesOf(dnd5e))?.releases).toEqual([{ ...listed, package: dnd5e }]);
    // A version removed and given again is saved anew.
    await store.saveReleases(MIDI, [listed], { source: 'crawl', at: later, remove: [listed.version] });
    expect((await store.releasesOf(MIDI))?.releases).toEqual([loaded, listed]);
  });

  // Regression: Drizzle's $onUpdate does not run for an upsert, so a replaced release kept its first time.
  it('records when a release last changed', async () => {
    await store.saveReleases(MIDI, [loaded], { source: 'foundry-index', at });
    const [first] = await db.select({ updatedAt: releases.updatedAt }).from(releases);
    await new Promise(resolve => setTimeout(resolve, 5));
    await store.saveReleases(MIDI, [loaded], { source: 'foundry-index', at: later });
    const [second] = await db.select({ updatedAt: releases.updatedAt }).from(releases);
    expect(second?.updatedAt.getTime()).toBeGreaterThan(first?.updatedAt.getTime() ?? Infinity);
  });

  it('keeps packages apart', async () => {
    const dnd5e = { type: 'system', id: 'dnd5e' } as const;
    await store.saveReleases(MIDI, [loaded], { source: 'foundry-index', at });
    await store.saveReleases(dnd5e, [{ ...listed, package: dnd5e }], { source: 'foundry-index', at: later });
    expect((await store.releasesOf(MIDI))?.releases).toEqual([loaded]);
    expect(await store.releasesOf({ type: 'world', id: 'midi-qol' })).toBeUndefined();
    expect(await store.status()).toEqual({ packages: 2, releases: 2, asOf: later, consistency: null });
  });

  it('refuses a release of another package, saving nothing', async () => {
    const stranger = { ...listed, package: { type: 'module', id: 'dae' } } as const;
    await expect(store.saveReleases(MIDI, [loaded, stranger], { source: 'x', at })).rejects.toThrow(
      'A release of module:dae is not of module:midi-qol',
    );
    expect(await store.status()).toEqual({ packages: 0, releases: 0, asOf: null, consistency: null });
  });
});

describe('drizzleStore, for universes', () => {
  const DND5E = { type: 'system', id: 'dnd5e' } as const;
  const dnd5eRelease: Release = { ...listed, package: DND5E, version: '5.1.0' };

  it('gives the releases of each package it knows, in the order asked, leaving out the others', async () => {
    await store.saveReleases(MIDI, [loaded, listed], { source: 'foundry-index', at });
    await store.saveReleases(DND5E, [dnd5eRelease], { source: 'foundry-index', at: later });
    const found = await store.releasesOfEach([DND5E, { type: 'module', id: 'nobody' }, MIDI]);
    expect([...found.keys()]).toEqual(['system:dnd5e', 'module:midi-qol']);
    expect(found.get('module:midi-qol')).toEqual({ releases: [loaded, listed], asOf: at, unavailable: null });
    expect(found.get('system:dnd5e')).toEqual({ releases: [dnd5eRelease], asOf: later, unavailable: null });
  });

  it('gives a package that cannot be had with none of the releases it held, and why', async () => {
    await store.saveReleases(MIDI, [loaded, listed], { source: 'crawl', at });
    await store.saveUnavailable(
      MIDI,
      { reason: 'gone', note: 'Its repository was deleted' },
      { source: 'crawl', at: later },
    );
    await store.saveUnavailable(DND5E, { reason: 'archived' }, { source: 'crawl', at });
    const found = await store.releasesOfEach([MIDI, DND5E]);
    expect(found.get('module:midi-qol')).toEqual({
      releases: [],
      asOf: later,
      unavailable: { reason: 'gone', note: 'Its repository was deleted' },
    });
    expect(found.get('system:dnd5e')).toEqual({ releases: [], asOf: at, unavailable: { reason: 'archived' } });
    expect(await store.declaredManifests({ type: 'module', id: 'lib-wrapper' })).toEqual([]);
  });

  it('makes a package available again when its releases are saved', async () => {
    await store.saveUnavailable(MIDI, { reason: 'archived' }, { source: 'crawl', at });
    await store.saveReleases(MIDI, [listed], { source: 'crawl', at: later });
    expect(await store.releasesOf(MIDI)).toEqual({ releases: [listed], asOf: later, unavailable: null });
  });

  it('gives nothing for no packages', async () => {
    expect((await store.releasesOfEach([])).size).toBe(0);
  });

  it("gives Foundry VTT's builds oldest first, by build number rather than text", async () => {
    const core: CoreRelease[] = [
      { version: '14.368', generation: 14, channel: 'stable' },
      { version: '13.351', generation: 13, channel: 'stable' },
      { version: '14.37', generation: 14, channel: 'testing' },
    ];
    await store.saveCoreReleases(core);
    expect(await store.coreReleases()).toEqual([core[1], core[2], core[0]]);
  });

  it('replaces a build it holds', async () => {
    await store.saveCoreReleases([{ version: '14.368', generation: 14, channel: 'testing' }]);
    await store.saveCoreReleases([{ version: '14.368', generation: 14, channel: 'stable' }]);
    await store.saveCoreReleases([]);
    expect(await store.coreReleases()).toEqual([{ version: '14.368', generation: 14, channel: 'stable' }]);
  });

  it('gives the gaps of the packages asked for, as recorded', async () => {
    const gaps: SourceGap[] = [
      {
        source: 'manifest',
        url: 'https://example.com/a.json',
        reason: 'http',
        status: 404,
        package: 'module:midi-qol',
        version: '13.0.5',
      },
      { source: 'github', url: 'https://api.github.com/x', reason: 'budget', package: 'module:dae' },
      { source: 'foundry-index', url: 'https://example.com/index', reason: 'network' },
    ];
    await store.recordGaps(gaps);
    await store.recordGaps([]);
    expect(await store.gapsOf(['module:midi-qol', 'module:dae'])).toEqual([gaps[0], gaps[1]]);
    expect(await store.gapsOf([])).toEqual([]);
  });

  it('queues a package for the most pressing reason it was queued for', async () => {
    await store.requestCrawl([
      { package: MIDI, reason: 'warm' },
      { package: DND5E, reason: 'refresh' },
    ]);
    await store.requestCrawl([
      { package: MIDI, reason: 'closure' },
      { package: DND5E, reason: 'warm' },
    ]);
    expect(await queue()).toEqual([
      { type: 'module', packageId: 'midi-qol', reason: 'closure' },
      { type: 'system', packageId: 'dnd5e', reason: 'refresh' },
    ]);
  });

  it('queues each package once, as asked for if it ever was', async () => {
    await store.requestCrawl([
      { package: MIDI, reason: 'request' },
      { package: DND5E, reason: 'closure' },
    ]);
    await store.requestCrawl([{ package: MIDI, reason: 'closure' }]);
    await store.requestCrawl([]);
    expect(await queue()).toEqual([
      { type: 'module', packageId: 'midi-qol', reason: 'request' },
      { type: 'system', packageId: 'dnd5e', reason: 'closure' },
    ]);
    await store.requestCrawl([{ package: DND5E, reason: 'request' }]);
    expect(await queue()).toEqual([
      { type: 'module', packageId: 'midi-qol', reason: 'request' },
      { type: 'system', packageId: 'dnd5e', reason: 'request' },
    ]);
  });
});

/** The crawl queue, oldest first. */
function queue() {
  return db
    .select({ type: crawlRequests.type, packageId: crawlRequests.packageId, reason: crawlRequests.reason })
    .from(crawlRequests)
    .orderBy(crawlRequests.id);
}

describe('drizzleStore, for the worker', () => {
  const DND5E = { type: 'system', id: 'dnd5e' } as const;
  const DAE = { type: 'module', id: 'dae' } as const;
  // Requests are queued as of the database's clock, so the worker asks as of a little after it, at each test's time:
  // these tests are slow enough, under coverage, for a time taken once to fall behind.
  const soon = () => new Date(Date.now() + 60_000);

  it('gives the next package to crawl: asked for first, then needed, then due a refresh, then to warm', async () => {
    await store.requestCrawl([
      { package: { type: 'module', id: 'socketlib' }, reason: 'warm' },
      { package: DAE, reason: 'refresh' },
      { package: DND5E, reason: 'closure' },
    ]);
    await store.requestCrawl([{ package: MIDI, reason: 'request' }]);
    const order: string[] = [];
    for (let next = await store.nextCrawl(soon()); next !== undefined; next = await store.nextCrawl(soon())) {
      order.push(`${next.reason} ${next.package.type}:${next.package.id} ${String(next.attempts)}`);
      await store.finishCrawl(next.id);
    }
    expect(order).toEqual([
      'request module:midi-qol 0',
      'closure system:dnd5e 0',
      'refresh module:dae 0',
      'warm module:socketlib 0',
    ]);
  });

  it('gives no package to warm when told not to', async () => {
    await store.requestCrawl([
      { package: DAE, reason: 'warm' },
      { package: DND5E, reason: 'refresh' },
    ]);
    expect(await store.nextCrawl(soon(), { warm: false })).toMatchObject({ package: DND5E });
    expect(await store.nextCrawl(soon(), { warm: false })).toBeUndefined();
    expect(await store.nextCrawl(soon())).toMatchObject({ package: DAE, reason: 'warm' });
  });

  it('holds a package taken from other crawls for an hour, unless it is finished first', async () => {
    await store.requestCrawl([
      { package: MIDI, reason: 'request' },
      { package: DAE, reason: 'request' },
    ]);
    const now = soon();
    const first = await store.nextCrawl(now);
    const second = await store.nextCrawl(now);
    expect([first?.package, second?.package]).toEqual([MIDI, DAE]);
    expect(await store.nextCrawl(now)).toBeUndefined();
    if (second === undefined) throw new Error('nothing queued');
    await store.finishCrawl(second.id);
    // Never finished, as when the worker stopped mid-crawl: given again once the hour is over.
    const hourOn = new Date(now.getTime() + 60 * 60 * 1000);
    expect(await store.nextCrawl(new Date(hourOn.getTime() - 1))).toBeUndefined();
    expect(await store.nextCrawl(hourOn)).toMatchObject({ package: MIDI, attempts: 0 });
  });

  it('gives nothing when the queue is empty', async () => {
    expect(await store.nextCrawl(soon())).toBeUndefined();
  });

  it('holds back a deferred package until its time, counting its failures', async () => {
    await store.requestCrawl([{ package: MIDI, reason: 'request' }]);
    const now = soon();
    const first = await store.nextCrawl(now);
    if (first === undefined) throw new Error('nothing queued');
    const until = new Date(now.getTime() + 60_000);
    await store.deferCrawl(first.id, until);
    expect(await store.nextCrawl(now)).toBeUndefined();
    expect(await store.nextCrawl(until)).toMatchObject({ id: first.id, attempts: 1 });
  });

  it("replaces a package's gaps, keeping other packages'", async () => {
    const old: SourceGap = { source: 'github', url: 'https://a', reason: 'network', package: 'module:midi-qol' };
    const other: SourceGap = { source: 'github', url: 'https://b', reason: 'network', package: 'module:dae' };
    const fresh: SourceGap = { source: 'manifest', url: 'https://c', reason: 'invalid', package: 'module:midi-qol' };
    await store.recordGaps([old, other]);
    await store.replaceGaps('module:midi-qol', [fresh]);
    expect(await store.gapsOf(['module:midi-qol', 'module:dae'])).toEqual([other, fresh]);
    await store.replaceGaps('module:midi-qol', []);
    expect(await store.gapsOf(['module:midi-qol'])).toEqual([]);
  });

  it('gives the manifest URLs relationships declare for a package, each once', async () => {
    const url = 'https://github.com/ruipin/fvtt-lib-wrapper/releases/latest/download/module.json';
    await store.saveReleases(MIDI, [loaded, { ...loaded, version: '13.0.3' }], { source: 'crawl', at });
    expect(await store.declaredManifests({ type: 'module', id: 'lib-wrapper' })).toEqual([url]);
    expect(await store.declaredManifests({ type: 'module', id: 'socketlib' })).toEqual([]);
  });

  it('says which packages it does not know', async () => {
    await store.saveReleases(MIDI, [], { source: 'crawl', at });
    expect(await store.unknownOf([DND5E, MIDI, DAE])).toEqual([DND5E, DAE]);
    expect(await store.unknownOf([])).toEqual([]);
  });

  it('records runs, and when a job last ended well', async () => {
    expect(await store.lastSuccess('core')).toBeNull();
    const failed = await store.startRun('core', at);
    await store.finishRun(failed, { at, outcome: 'failed', requests: 1, error: 'unreachable' });
    expect(await store.lastSuccess('core')).toBeNull();
    const ok = await store.startRun('core', at);
    await store.finishRun(ok, { at: later, outcome: 'ok', requests: 2 });
    const other = await store.startRun('crawl', at);
    await store.finishRun(other, { at: new Date('2026-10-25T00:00:00Z'), outcome: 'ok', requests: 3 });
    expect(await store.lastSuccess('core')).toEqual(later);
  });
});

describe('drizzleStore, for refreshing', () => {
  const DND5E = { type: 'system', id: 'dnd5e' } as const;

  it('gives every package it holds, with its sync time and listing details', async () => {
    await store.saveReleases(MIDI, [], { source: 'crawl', at });
    await store.saveReleases(DND5E, [], { source: 'crawl', at: later });
    expect(await store.heldPackages()).toEqual([
      { ref: MIDI, syncedAt: at, listingUpdatedAt: null, title: null, premium: false, unavailable: null },
      { ref: DND5E, syncedAt: later, listingUpdatedAt: null, title: null, premium: false, unavailable: null },
    ]);
  });

  it("saves the index's details of the packages it holds, and of no others", async () => {
    const day = new Date('2026-10-01T00:00:00.000Z');
    await store.saveReleases(MIDI, [], { source: 'crawl', at });
    await store.saveListings([
      { ref: MIDI, listingUpdatedAt: day, title: 'Midi QOL', premium: true },
      { ref: DND5E, listingUpdatedAt: day, title: 'D&D Fifth Edition', premium: false },
    ]);
    await store.saveListings([]);
    expect(await store.heldPackages()).toEqual([
      { ref: MIDI, syncedAt: at, listingUpdatedAt: day, title: 'Midi QOL', premium: true, unavailable: null },
    ]);
  });
});

describe('drizzleStore, for lookups', () => {
  const DAE = { type: 'module', id: 'dae' } as const;
  const soon = () => new Date(Date.now() + 60_000);

  it("gives what is known of each package held, the index's title and premium flag over those kept with it", async () => {
    await store.saveReleases(MIDI, [loaded], { source: 'crawl', at });
    await store.saveReleases(DAE, [], { source: 'crawl', at: later });
    await store.saveListings([{ ref: DAE, listingUpdatedAt: at, title: 'DAE (held)', premium: true }]);
    await store.saveIndex(
      [
        {
          ref: MIDI,
          lastUpdated: at,
          title: 'Midi QOL',
          premium: false,
          archived: false,
          details: { ...NO_DETAILS, latestVersion: '13.0.4' },
        },
      ],
      at,
    );
    await store.saveOwnChecks([{ ref: MIDI, outcome: 'read', version: '13.0.4', changed: false }], later);
    const details = await store.detailsOf([MIDI, DAE, { type: 'module', id: 'nobody' }]);
    expect(Object.fromEntries(details)).toEqual({
      'module:midi-qol': {
        title: 'Midi QOL',
        latest: '13.0.4',
        premium: false,
        syncedAt: at,
        ownVersion: '13.0.4',
        ownReadAt: later,
        ownCheckedAt: later,
      },
      'module:dae': {
        title: 'DAE (held)',
        latest: null,
        premium: true,
        syncedAt: later,
        ownVersion: null,
        ownReadAt: null,
        ownCheckedAt: null,
      },
    });
    expect((await store.detailsOf([])).size).toBe(0);
  });

  it("gives a package's title from its own manifest where the index lists none, keeping it through later checks", async () => {
    const mathjs = { type: 'module', id: '_mathjs' } as const;
    await store.saveReleases(mathjs, [], { source: 'crawl', at });
    expect((await store.detailsOf([mathjs])).get('module:_mathjs')?.title).toBeNull();
    await store.saveOwnChecks(
      [{ ref: mathjs, outcome: 'read', version: '7.5.1', title: 'Math.js', changed: false }],
      at,
    );
    expect((await store.detailsOf([mathjs])).get('module:_mathjs')?.title).toBe('Math.js');
    // A check that gives none, or fails, keeps the title last read.
    await store.saveOwnChecks([{ ref: mathjs, outcome: 'read', version: '7.5.2', changed: false }], later);
    await store.saveOwnChecks([{ ref: mathjs, outcome: 'failed', changed: false }], later);
    expect((await store.detailsOf([mathjs])).get('module:_mathjs')?.title).toBe('Math.js');
  });

  it('keeps the manifest URL a client gave with a package queued, until it is crawled', async () => {
    await store.requestCrawl([{ package: MIDI, reason: 'warm' }]);
    await store.requestCrawl([{ package: MIDI, reason: 'request', manifest: 'https://example.com/a.json' }]);
    // Asked for again without one: the one given is kept.
    await store.requestCrawl([{ package: MIDI, reason: 'request' }]);
    await store.requestCrawl([{ package: DAE, reason: 'request' }]);
    expect(await store.nextCrawl(soon())).toMatchObject({ package: MIDI, manifest: 'https://example.com/a.json' });
    expect(await store.nextCrawl(soon())).not.toHaveProperty('manifest');
  });
});

describe("drizzleStore, giving Foundry VTT's listing", () => {
  const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
    ref: { type: 'module', id },
    lastUpdated: at,
    title: id,
    premium: false,
    archived: false,
    details: NO_DETAILS,
    ...change,
  });
  const index = [
    entry('midi-qol', {
      premium: true,
      details: {
        ...NO_DETAILS,
        summary: 'Automation',
        author: { name: 'tim posney', username: 'tim-posney' },
        url: 'https://github.com/tposney/midi-qol',
        tags: ['combat'],
        systems: ['dnd5e'],
        exclusive: true,
        status: 'approved',
        latestVersion: '14.0.20',
        versions: [
          { version: '14.0.20', minimum: '14.368', maximum: null, verified: '14.368', manifest: null, notes: null },
        ],
      },
    }),
    entry('old', { details: { ...NO_DETAILS, status: 'archived' } }),
    entry('dnd5e', { ref: { type: 'system', id: 'dnd5e' } }),
    entry('world', { ref: { type: 'world', id: 'world' } }),
  ];

  it('gives the packages of a type, or of both, neither archived nor delisted nor worlds', async () => {
    await store.saveIndex([...index, entry('delisted')], at);
    await store.saveIndex(index, later);
    expect(await store.listing('module')).toEqual([
      {
        ref: MIDI,
        title: 'midi-qol',
        summary: 'Automation',
        author: 'tim posney',
        url: 'https://github.com/tposney/midi-qol',
        tags: ['combat'],
        systems: ['dnd5e'],
        premium: true,
        exclusive: true,
        latest: '14.0.20',
        versions: index[0]?.details.versions,
        listed: true,
      },
    ]);
    expect((await store.listing('system')).map(row => row.ref)).toEqual([{ type: 'system', id: 'dnd5e' }]);
    expect((await store.listing()).map(row => row.ref.id)).toEqual(['midi-qol', 'dnd5e']);
  });

  it('gives a stamp that changes whenever the copy of the listing does', async () => {
    expect(await store.listingStamp()).toEqual({ count: 0, changedAt: null, stars: NO_STARS });
    await store.saveIndex(index, at);
    expect(await store.listingStamp('module')).toEqual({ count: 1, changedAt: at, stars: NO_STARS });
    expect(await store.listingStamp()).toEqual({ count: 2, changedAt: at, stars: NO_STARS });
    // Archived later: one fewer offered, and changed then.
    await store.saveIndex(
      [entry('midi-qol', { details: { ...NO_DETAILS, status: 'archived' } }), ...index.slice(1)],
      later,
    );
    expect(await store.listingStamp('module')).toEqual({ count: 0, changedAt: later, stars: NO_STARS });
  });
});

describe('drizzleStore, for packages Foundry VTT does not list', () => {
  const EMMA = { type: 'module', id: 'emma' } as const;
  const PRIVATE = { type: 'module', id: 'home-brew' } as const;
  const emmaRelease: Release = {
    ...loaded,
    package: EMMA,
    version: '0.16.0',
    manifest: 'https://raw.githubusercontent.com/Mondarth/EMMA/main/packages/module/module.json',
    origin: 'https://raw.githubusercontent.com/Mondarth/EMMA/main/packages/module/module.json',
    relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
  };
  /** Its own manifest, as the worker last read it. */
  const ownRead = (ref: typeof EMMA | typeof PRIVATE, manifestUrl: string) =>
    store.saveOwnChecks(
      [
        {
          ref,
          outcome: 'read',
          version: '0.16.0',
          title: 'EMMA - Enhanced Module Manager Application',
          manifestUrl,
          summary: 'Replaces the module manager',
          author: 'Ulenar of Mondarth',
          url: 'https://github.com/Mondarth/EMMA',
          changed: false,
        },
      ],
      at,
    );
  const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
    ref: { type: 'module', id },
    lastUpdated: at,
    title: id,
    premium: false,
    archived: false,
    details: NO_DETAILS,
    ...change,
  });
  const setVisibility = (
    ref: { type: 'module' | 'system'; id: string },
    visibility: 'public' | 'protected' | 'private',
  ) =>
    db.execute(sql`update packages set visibility = ${visibility} where type = ${ref.type} and package_id = ${ref.id}`);

  // Regression: search, browse and the listing gave Foundry VTT's listing alone, so a package the catalogue knows, and
  // that anyone may read the manifest of, was never found, as EMMA's module, published ahead of the listing.
  it('lists one whose own manifest anyone may read, from a public forge, marked as not on the listing', async () => {
    await store.saveReleases(EMMA, [emmaRelease], { source: 'crawl', at });
    await ownRead(EMMA, emmaRelease.manifest ?? '');
    expect(await store.listing('module')).toEqual([
      {
        ref: EMMA,
        title: 'EMMA - Enhanced Module Manager Application',
        summary: 'Replaces the module manager',
        author: 'Ulenar of Mondarth',
        url: 'https://github.com/Mondarth/EMMA',
        tags: [],
        systems: [],
        premium: false,
        exclusive: false,
        latest: '0.16.0',
        versions: [],
        listed: false,
      },
    ]);
  });

  it('keeps out one whose manifest is elsewhere, or never read, and one archived or delisted from the listing', async () => {
    await store.saveReleases(PRIVATE, [{ ...emmaRelease, package: PRIVATE }], { source: 'crawl', at });
    await ownRead(PRIVATE, 'https://foundry.example.org/modules/home-brew/module.json');
    await store.saveReleases(EMMA, [emmaRelease], { source: 'crawl', at });
    expect(await store.listing()).toEqual([]);

    // On the listing once, then archived there: protected, so not listed, whatever its manifest.
    await store.saveIndex([entry('emma', { archived: true, details: { ...NO_DETAILS, status: 'archived' } })], at);
    await ownRead(EMMA, emmaRelease.manifest ?? '');
    expect(await store.listing()).toEqual([]);
  });

  it('follows the visibility set, over the default, either way', async () => {
    await store.saveIndex([entry('midi-qol')], at);
    await store.saveReleases(MIDI, [loaded], { source: 'crawl', at });
    await store.saveReleases(PRIVATE, [{ ...emmaRelease, package: PRIVATE }], { source: 'crawl', at });
    await ownRead(PRIVATE, 'https://foundry.example.org/modules/home-brew/module.json');
    expect((await store.listing()).map(row => [row.ref.id, row.listed])).toEqual([['midi-qol', true]]);

    await setVisibility(MIDI, 'protected');
    await setVisibility(PRIVATE, 'public');
    expect((await store.listing()).map(row => [row.ref.id, row.listed])).toEqual([['home-brew', false]]);
  });

  it('set public, gives what the listing last gave, or nothing, where its own manifest gives nothing', async () => {
    // Archived on the listing, never read: what the listing last gave.
    await store.saveIndex(
      [entry('midi-qol', { title: 'Midi QOL', archived: true, details: { ...NO_DETAILS, status: 'archived' } })],
      at,
    );
    await store.saveReleases(MIDI, [loaded], { source: 'crawl', at });
    // Never on the listing, never read: nothing.
    await store.saveReleases(PRIVATE, [{ ...emmaRelease, package: PRIVATE }], { source: 'crawl', at });
    await setVisibility(MIDI, 'public');
    await setVisibility(PRIVATE, 'public');
    expect(
      (await store.listing()).map(row => [row.ref.id, row.listed, row.title, row.author, row.summary, row.url]),
    ).toEqual([
      ['midi-qol', false, 'Midi QOL', null, null, null],
      ['home-brew', false, null, null, null, null],
    ]);
  });

  it('says which packages are private, to be answered as unknown', async () => {
    await store.saveReleases(EMMA, [emmaRelease], { source: 'crawl', at });
    await store.saveReleases(PRIVATE, [{ ...emmaRelease, package: PRIVATE }], { source: 'crawl', at });
    expect(await store.privateOf([EMMA, PRIVATE])).toEqual(new Set());
    await setVisibility(PRIVATE, 'private');
    expect(await store.privateOf([EMMA, PRIVATE])).toEqual(new Set(['module:home-brew']));
    expect(await store.privateOf([])).toEqual(new Set());
  });

  it("changes the listing's stamp when one comes to be listed, or its details change", async () => {
    await store.saveReleases(EMMA, [emmaRelease], { source: 'crawl', at });
    expect(await store.listingStamp('module')).toEqual({ count: 0, changedAt: null, stars: NO_STARS });
    await ownRead(EMMA, emmaRelease.manifest ?? '');
    expect(await store.listingStamp('module')).toEqual({ count: 1, changedAt: at, stars: NO_STARS });
    // Read again, unchanged: the stamp is as it was.
    await store.saveOwnChecks(
      [
        {
          ref: EMMA,
          outcome: 'read',
          version: '0.16.0',
          title: 'EMMA - Enhanced Module Manager Application',
          manifestUrl: emmaRelease.manifest ?? '',
          summary: 'Replaces the module manager',
          author: 'Ulenar of Mondarth',
          url: 'https://github.com/Mondarth/EMMA',
          changed: false,
        },
      ],
      later,
    );
    expect(await store.listingStamp('module')).toEqual({ count: 1, changedAt: at, stars: NO_STARS });
  });
});

describe('drizzleStore, for saved filters', () => {
  const ADA = 'user-ada';
  const BOB = 'user-bob';

  it('saves a user’s filters, in the order saved, and gives them to that user alone', async () => {
    expect(await store.savedFilters(ADA)).toEqual([]);
    const first = await store.saveFilter(ADA, { name: 'Saved Filter 1', query: 'q=dice' });
    const second = await store.saveFilter(ADA, { name: 'Saved Filter 2', query: 'tag=sheets' });
    await store.saveFilter(BOB, { name: 'Saved Filter 1', query: 'type=system' });
    expect(first).toEqual({ id: expect.any(Number) as unknown, name: 'Saved Filter 1', query: 'q=dice' });
    expect(await store.savedFilters(ADA)).toEqual([first, second]);
    expect((await store.savedFilters(BOB)).map(filter => filter.query)).toEqual(['type=system']);
  });

  it('renames a user’s filter, and not another’s', async () => {
    const saved = await store.saveFilter(ADA, { name: 'Saved Filter 1', query: 'q=dice' });
    expect(await store.renameFilter(BOB, saved.id, 'Mine')).toBe(false);
    expect(await store.renameFilter(ADA, saved.id, 'Dice')).toBe(true);
    expect(await store.savedFilters(ADA)).toEqual([{ ...saved, name: 'Dice' }]);
    expect(await store.renameFilter(ADA, saved.id + 99, 'Nothing')).toBe(false);
  });

  it('deletes a user’s filter, which can be restored, in its place, until a day has passed', async () => {
    const dayBefore = new Date(at.getTime() - 24 * 60 * 60 * 1000);
    const first = await store.saveFilter(ADA, { name: 'Saved Filter 1', query: 'q=dice' });
    const second = await store.saveFilter(ADA, { name: 'Saved Filter 2', query: 'tag=sheets' });
    expect(await store.deleteFilter(BOB, first.id, at)).toBe(false);
    expect(await store.deleteFilter(ADA, first.id, at)).toBe(true);
    expect(await store.deleteFilter(ADA, first.id, at)).toBe(false);
    expect(await store.renameFilter(ADA, first.id, 'Gone')).toBe(false);
    expect(await store.savedFilters(ADA)).toEqual([second]);
    expect(await store.restoreFilter(BOB, first.id, dayBefore)).toBe(false);
    // Deleted before the time given, it is past restoring.
    expect(await store.restoreFilter(ADA, first.id, later)).toBe(false);
    expect(await store.restoreFilter(ADA, first.id, dayBefore)).toBe(true);
    expect(await store.restoreFilter(ADA, first.id, dayBefore)).toBe(false);
    expect(await store.savedFilters(ADA)).toEqual([first, second]);
    // Deleted, then another deleted more than a day later: the first is forgotten.
    await store.deleteFilter(ADA, first.id, at);
    const dayAfter = new Date(at.getTime() + 25 * 60 * 60 * 1000);
    await store.deleteFilter(ADA, second.id, dayAfter);
    expect(await store.restoreFilter(ADA, first.id, dayBefore)).toBe(false);
    expect(await store.restoreFilter(ADA, second.id, at)).toBe(true);
  });

  it('gives a user’s filters deleted since a time, the latest deleted first', async () => {
    const first = await store.saveFilter(ADA, { name: 'Saved Filter 1', query: 'q=dice' });
    const second = await store.saveFilter(ADA, { name: 'Saved Filter 2', query: 'tag=sheets' });
    const third = await store.saveFilter(ADA, { name: 'Kept', query: '' });
    const bobs = await store.saveFilter(BOB, { name: 'Bob’s', query: '' });
    await store.deleteFilter(ADA, first.id, at);
    await store.deleteFilter(ADA, second.id, later);
    await store.deleteFilter(BOB, bobs.id, later);
    expect(await store.deletedFilters(ADA, at)).toEqual([
      { ...second, deletedAt: later.toISOString() },
      { ...first, deletedAt: at.toISOString() },
    ]);
    // Since a time after the first was deleted, only the second.
    expect((await store.deletedFilters(ADA, later)).map(filter => filter.id)).toEqual([second.id]);
    expect((await store.savedFilters(ADA)).map(filter => filter.id)).toEqual([third.id]);
  });
});

describe('drizzleStore, for projects', () => {
  const ADA = 'user-ada';
  const BOB = 'user-bob';
  const BASE = {
    core: '13.351',
    system: { id: 'dnd5e', version: '5.2.4' },
    modules: [{ id: 'dice-so-nice', version: '5.2.1' }],
  };
  const NONE = { core: null, system: null, modules: [] };
  const dayBefore = new Date(at.getTime() - 24 * 60 * 60 * 1000);

  it('makes a user’s projects, with their hypotheticals, in the order made, theirs alone', async () => {
    expect(await store.projects(ADA)).toEqual([]);
    const first = await store.createProject(ADA, { name: 'Project 1', base: BASE });
    const second = await store.createProject(ADA, { name: 'Project 2', base: NONE });
    await store.createProject(BOB, { name: 'Bob’s', base: NONE });
    expect(first).toEqual({ id: expect.any(Number) as unknown, name: 'Project 1', base: BASE, hypotheticals: [] });
    const target = { ...BASE, core: '14.360' };
    const hypothetical = await store.createHypothetical(ADA, first.id, { name: 'Hypothetical 1', setup: target });
    expect(hypothetical).toEqual({
      id: expect.any(Number) as unknown,
      name: 'Hypothetical 1',
      setup: target,
      plan: null,
    });
    // Not of another’s project.
    expect(await store.createHypothetical(BOB, first.id, { name: 'Mine', setup: NONE })).toBeUndefined();
    expect(await store.projects(ADA)).toEqual([{ ...first, hypotheticals: [hypothetical] }, second]);
    expect((await store.projects(BOB)).map(project => project.name)).toEqual(['Bob’s']);
  });

  it('changes a user’s project and its hypotheticals, and not another’s', async () => {
    const project = await store.createProject(ADA, { name: 'Project 1', base: NONE });
    const hypothetical = await store.createHypothetical(ADA, project.id, { name: 'Hypothetical 1', setup: NONE });
    if (hypothetical === undefined) throw new Error('No hypothetical');
    expect(await store.updateProject(BOB, project.id, { name: 'Mine' })).toBe(false);
    expect(await store.updateProject(ADA, project.id, { name: 'Table', base: BASE })).toBe(true);
    expect(await store.updateHypothetical(BOB, hypothetical.id, { name: 'Mine' })).toBe(false);
    expect(await store.updateHypothetical(ADA, hypothetical.id, { setup: BASE })).toBe(true);
    expect(await store.updateHypothetical(ADA, hypothetical.id, { name: 'Up to 14' })).toBe(true);
    expect(await store.projects(ADA)).toEqual([
      {
        id: project.id,
        name: 'Table',
        base: BASE,
        hypotheticals: [{ id: hypothetical.id, name: 'Up to 14', setup: BASE, plan: null }],
      },
    ]);
  });

  it('keeps a hypothetical’s plan, until it is reset, and forgets one of a shape no longer read', async () => {
    const project = await store.createProject(ADA, { name: 'Project 1', base: NONE });
    const hypothetical = await store.createHypothetical(ADA, project.id, { name: 'Hypothetical 1', setup: NONE });
    if (hypothetical === undefined) throw new Error('No hypothetical');
    const plan = {
      plannedAt: at.toISOString(),
      base: NONE,
      setup: NONE,
      outcome: { kind: 'impossible' as const, noSystem: true, explanation: [] },
    };
    expect(await store.updateHypothetical(ADA, hypothetical.id, { plan })).toBe(true);
    expect((await store.projects(ADA))[0]?.hypotheticals[0]?.plan).toEqual(plan);
    expect(await store.updateHypothetical(ADA, hypothetical.id, { plan: null })).toBe(true);
    expect((await store.projects(ADA))[0]?.hypotheticals[0]?.plan).toBeNull();
    await store.updateHypothetical(ADA, hypothetical.id, { plan: { ...plan, outcome: { kind: 'older' } } as never });
    expect((await store.projects(ADA))[0]?.hypotheticals[0]?.plan).toBeNull();
  });

  it('deletes a user’s project, its hypotheticals with it, which can be restored until a day has passed', async () => {
    const project = await store.createProject(ADA, { name: 'Project 1', base: NONE });
    const hypothetical = await store.createHypothetical(ADA, project.id, { name: 'Hypothetical 1', setup: NONE });
    if (hypothetical === undefined) throw new Error('No hypothetical');
    expect(await store.deleteProject(BOB, project.id, at)).toBe(false);
    expect(await store.deleteProject(ADA, project.id, at)).toBe(true);
    expect(await store.deleteProject(ADA, project.id, at)).toBe(false);
    expect(await store.projects(ADA)).toEqual([]);
    // Its hypotheticals, with it, are no more to be changed.
    expect(await store.updateHypothetical(ADA, hypothetical.id, { name: 'Gone' })).toBe(false);
    expect(await store.createHypothetical(ADA, project.id, { name: 'Gone', setup: NONE })).toBeUndefined();
    expect(await store.updateProject(ADA, project.id, { name: 'Gone' })).toBe(false);
    expect(await store.deletedProjects(ADA, dayBefore)).toEqual([
      { id: project.id, name: 'Project 1', deletedAt: at.toISOString() },
    ]);
    expect(await store.restoreProject(BOB, project.id, dayBefore)).toBe(false);
    expect(await store.restoreProject(ADA, project.id, later)).toBe(false);
    expect(await store.restoreProject(ADA, project.id, dayBefore)).toBe(true);
    expect((await store.projects(ADA))[0]?.hypotheticals).toEqual([
      { id: hypothetical.id, name: 'Hypothetical 1', setup: NONE, plan: null },
    ]);
    // Deleted, then another deleted more than a day later: the first is forgotten, its hypotheticals with it.
    const other = await store.createProject(ADA, { name: 'Project 2', base: NONE });
    await store.deleteProject(ADA, project.id, at);
    await store.deleteProject(ADA, other.id, new Date(at.getTime() + 25 * 60 * 60 * 1000));
    expect(await store.restoreProject(ADA, project.id, dayBefore)).toBe(false);
    expect((await store.deletedProjects(ADA, dayBefore)).map(deleted => deleted.id)).toEqual([other.id]);
  });

  it('deletes a hypothetical, which can be restored until a day has passed, then forgets it', async () => {
    const project = await store.createProject(ADA, { name: 'Project 1', base: NONE });
    const first = await store.createHypothetical(ADA, project.id, { name: 'Hypothetical 1', setup: NONE });
    const second = await store.createHypothetical(ADA, project.id, { name: 'Hypothetical 2', setup: NONE });
    if (first === undefined || second === undefined) throw new Error('No hypothetical');
    expect(await store.deleteHypothetical(BOB, first.id, at)).toBe(false);
    expect(await store.deleteHypothetical(ADA, first.id, at)).toBe(true);
    expect(await store.deleteHypothetical(ADA, first.id, at)).toBe(false);
    await store.deleteHypothetical(ADA, second.id, later);
    expect(await store.deletedHypotheticals(ADA, dayBefore)).toEqual([
      { id: second.id, name: 'Hypothetical 2', deletedAt: later.toISOString(), projectId: project.id },
      { id: first.id, name: 'Hypothetical 1', deletedAt: at.toISOString(), projectId: project.id },
    ]);
    expect(await store.deletedHypotheticals(BOB, dayBefore)).toEqual([]);
    expect(await store.restoreHypothetical(BOB, first.id, dayBefore)).toBe(false);
    expect(await store.restoreHypothetical(ADA, first.id, later)).toBe(false);
    expect(await store.restoreHypothetical(ADA, first.id, dayBefore)).toBe(true);
    expect((await store.projects(ADA))[0]?.hypotheticals.map(kept => kept.id)).toEqual([first.id]);
    // A day after, deleting a project forgets the hypothetical deleted before.
    await store.deleteProject(
      ADA,
      (await store.createProject(ADA, { name: 'Other', base: NONE })).id,
      new Date(later.getTime() + 25 * 60 * 60 * 1000),
    );
    expect(await store.restoreHypothetical(ADA, second.id, dayBefore)).toBe(false);
  });
});

describe('drizzleStore, for browsing', () => {
  it('gives every release of every package available, with its game systems, loaded or only listed', async () => {
    expect(await store.browseReleases()).toEqual([]);
    await store.saveReleases(MIDI, [loaded, listed], { source: 'crawl', at });
    expect(await store.browseReleases()).toEqual([
      {
        package: MIDI,
        version: '13.0.4',
        minimum: '13',
        verified: '13.351',
        maximum: '13',
        loaded: true,
        unlisted: false,
        systems: [{ id: 'dnd5e', minimum: '4.0.0', maximum: null }],
      },
      {
        package: MIDI,
        version: '13.0.5',
        minimum: null,
        verified: null,
        maximum: null,
        loaded: false,
        // Published ahead of Foundry's listing.
        unlisted: true,
        systems: [],
      },
    ]);
    // A package no longer available is browsed no more.
    await store.saveUnavailable(MIDI, { reason: 'archived' }, { source: 'crawl', at: later });
    expect(await store.browseReleases()).toEqual([]);
  });
});

describe("drizzleStore, for checking packages' own manifests", () => {
  const DAE = { type: 'module', id: 'dae' } as const;
  const DND5E = { type: 'system', id: 'dnd5e' } as const;
  const own = () =>
    db
      .select({
        packageId: packages.packageId,
        ownVersion: packages.ownVersion,
        ownCheckedAt: packages.ownCheckedAt,
        ownReadAt: packages.ownReadAt,
      })
      .from(packages)
      .orderBy(packages.id);

  it('gives those due: never checked first, then the least recently checked, of the available, at most so many', async () => {
    for (const ref of [MIDI, DAE, DND5E]) await store.saveReleases(ref, [], { source: 'crawl', at });
    await store.saveUnavailable({ type: 'module', id: 'gone' }, { reason: 'gone' }, { source: 'crawl', at });
    await store.saveOwnChecks([{ ref: MIDI, outcome: 'none', changed: false }], later);
    await store.saveOwnChecks([{ ref: DAE, outcome: 'none', changed: false }], at);
    expect(await store.ownChecksDue(new Date(later.getTime() + 1), 10)).toEqual([DND5E, DAE, MIDI]);
    expect(await store.ownChecksDue(later, 10)).toEqual([DND5E, DAE]);
    expect(await store.ownChecksDue(later, 1)).toEqual([DND5E]);
  });

  it('keeps what each check found: the version read, none, or what was last read when it fails', async () => {
    for (const ref of [MIDI, DAE, DND5E]) await store.saveReleases(ref, [], { source: 'crawl', at });
    await store.saveOwnChecks(
      [
        { ref: MIDI, outcome: 'read', version: '13.0.5', changed: true },
        { ref: DAE, outcome: 'read', version: '1.0.0', changed: false },
      ],
      at,
    );
    await store.saveOwnChecks(
      [
        { ref: DAE, outcome: 'failed', changed: false },
        { ref: DND5E, outcome: 'none', changed: false },
      ],
      later,
    );
    await store.saveOwnChecks([], later);
    expect(await own()).toEqual([
      { packageId: 'midi-qol', ownVersion: '13.0.5', ownCheckedAt: at, ownReadAt: at },
      { packageId: 'dae', ownVersion: '1.0.0', ownCheckedAt: later, ownReadAt: at },
      { packageId: 'dnd5e', ownVersion: null, ownCheckedAt: later, ownReadAt: null },
    ]);
  });
});

describe('drizzleStore, for consistency checks', () => {
  const report = (at: Date, held: number) => ({
    at: at.toISOString(),
    listed: 3,
    held,
    versionsMissing: 1,
    latestMissing: 0,
    listingsDiffer: 2,
    archivedHeld: 0,
    ownMissing: 1,
    requeued: 2,
  });

  it('gives the latest report with the status', async () => {
    await store.saveConsistency(report(at, 1));
    await store.saveConsistency(report(later, 2));
    expect((await store.status()).consistency).toEqual(report(later, 2));
  });

  it("gives the index's copy, delisted entries and worlds left out, and every package held with its releases", async () => {
    const versions = [
      { version: '13.0.4', minimum: '13', maximum: null, verified: '13.351', manifest: null, notes: null },
    ];
    const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
      ref: { type: 'module', id },
      lastUpdated: at,
      title: id,
      premium: false,
      archived: false,
      details: NO_DETAILS,
      ...change,
    });
    await store.saveIndex(
      [
        entry('midi-qol', { details: { ...NO_DETAILS, latestVersion: '13.0.4', versions } }),
        entry('old', { details: { ...NO_DETAILS, status: 'archived' } }),
        entry('world', { ref: { type: 'world', id: 'world' } }),
        entry('delisted'),
      ],
      at,
    );
    await store.saveIndex(
      [
        entry('midi-qol', { details: { ...NO_DETAILS, latestVersion: '13.0.4', versions } }),
        entry('old', { details: { ...NO_DETAILS, status: 'archived' } }),
        entry('world', { ref: { type: 'world', id: 'world' } }),
      ],
      later,
    );
    await store.saveReleases(MIDI, [loaded, listed], { source: 'crawl', at });
    await store.saveOwnChecks([{ ref: MIDI, outcome: 'read', version: '13.0.6', changed: true }], at);
    await store.saveUnavailable({ type: 'module', id: 'gone' }, { reason: 'gone' }, { source: 'crawl', at });

    expect(await store.consistencyInputs()).toEqual({
      indexed: [
        { ref: MIDI, archived: false, latestVersion: '13.0.4', versions },
        { ref: { type: 'module', id: 'old' }, archived: true, latestVersion: null, versions: [] },
      ],
      held: [
        {
          ref: MIDI,
          unavailable: null,
          ownVersion: '13.0.6',
          releases: [{ version: '13.0.4', listing: { minimum: '13', verified: '13' } }, { version: '13.0.5' }],
        },
        { ref: { type: 'module', id: 'gone' }, unavailable: 'gone', ownVersion: null, releases: [] },
      ],
    });
  });
});

describe("drizzleStore, keeping Foundry VTT's index", () => {
  const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
    ref: { type: 'module', id },
    lastUpdated: at,
    title: id,
    premium: false,
    archived: false,
    details: NO_DETAILS,
    ...change,
  });
  const kept = () =>
    db
      .select({
        packageId: listings.packageId,
        title: listings.title,
        delistedAt: listings.delistedAt,
        updatedAt: listings.updatedAt,
      })
      .from(listings)
      .orderBy(listings.packageId);

  it('keeps every entry, held or not, with what its listing shows', async () => {
    const details = {
      ...NO_DETAILS,
      summary: 'Automation',
      author: { name: 'tim posney', username: 'tim-posney' },
      provider: { id: 'pelgrane', name: 'Pelgrane Press' },
      url: 'https://github.com/tposney/midi-qol',
      marketplaceUrl: 'https://store.test/midi',
      tags: ['combat'],
      systems: ['dnd5e'],
      exclusive: true,
      status: 'approved',
      latestVersion: '14.0.20',
      versions: [
        { version: '14.0.20', minimum: '14.368', maximum: '14.999', verified: '14.368', manifest: null, notes: null },
      ],
    };
    expect(await store.saveIndex([entry('midi-qol', { premium: true, details }), entry('dae')], at)).toEqual({
      added: 2,
      changed: 0,
      delisted: 0,
    });
    const [midi] = await db
      .select()
      .from(listings)
      .where(sql`${listings.packageId} = 'midi-qol'`);
    expect(midi).toMatchObject({
      type: 'module',
      title: 'midi-qol',
      summary: 'Automation',
      authorName: 'tim posney',
      authorUsername: 'tim-posney',
      providerId: 'pelgrane',
      providerName: 'Pelgrane Press',
      url: 'https://github.com/tposney/midi-qol',
      marketplaceUrl: 'https://store.test/midi',
      tags: ['combat'],
      systems: ['dnd5e'],
      premium: true,
      exclusive: true,
      status: 'approved',
      lastUpdated: at,
      latestVersion: '14.0.20',
      versions: details.versions,
      delistedAt: null,
      updatedAt: at,
    });
    expect(await store.heldPackages()).toEqual([]);
  });

  it('writes only the entries that changed', async () => {
    await store.saveIndex([entry('midi-qol'), entry('dae')], at);
    expect(await store.saveIndex([entry('midi-qol', { title: 'Midi QOL' }), entry('dae')], later)).toEqual({
      added: 0,
      changed: 1,
      delisted: 0,
    });
    expect(await kept()).toEqual([
      { packageId: 'dae', title: 'dae', delistedAt: null, updatedAt: at },
      { packageId: 'midi-qol', title: 'Midi QOL', delistedAt: null, updatedAt: later },
    ]);
  });

  it('marks an entry the index no longer lists delisted, and not when it is listed again', async () => {
    await store.saveIndex([entry('midi-qol'), entry('dae'), entry('socketlib')], at);
    expect(await store.saveIndex([entry('midi-qol'), entry('dae')], later)).toEqual({
      added: 0,
      changed: 0,
      delisted: 1,
    });
    expect((await kept()).find(row => row.packageId === 'socketlib')).toMatchObject({ delistedAt: later });
    // Delisted once: not again.
    expect(await store.saveIndex([entry('midi-qol'), entry('dae')], later)).toMatchObject({ delisted: 0 });

    const again = new Date('2026-10-24T11:00:00.000Z');
    expect(await store.saveIndex([entry('midi-qol'), entry('dae'), entry('socketlib')], again)).toEqual({
      added: 0,
      changed: 1,
      delisted: 0,
    });
    expect((await kept()).find(row => row.packageId === 'socketlib')).toMatchObject({
      delistedAt: null,
      updatedAt: again,
    });
  });

  it('delists none when the index lists fewer than half the entries kept', async () => {
    await store.saveIndex([entry('a'), entry('b'), entry('c'), entry('d'), entry('e')], at);
    expect(await store.saveIndex([entry('a'), entry('b')], later)).toEqual({ added: 0, changed: 0, delisted: 0 });
    expect(await store.saveIndex([], later)).toMatchObject({ delisted: 0 });
    expect((await kept()).every(row => row.delistedAt === null)).toBe(true);
  });

  it('tells apart packages of two types with one id', async () => {
    await store.saveIndex([entry('dnd5e'), entry('dnd5e', { ref: { type: 'system', id: 'dnd5e' } })], at);
    expect(await kept()).toHaveLength(2);
  });

  it('gives the packages to warm: listed, not archived, not held and not queued, the most recently changed first', async () => {
    const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
    const index = [
      entry('old', { lastUpdated: day('2026-01-01') }),
      entry('new', { lastUpdated: day('2026-10-01') }),
      entry('undated', { lastUpdated: null }),
      entry('archived', { details: { ...NO_DETAILS, status: 'archived' } }),
      entry('approved', { lastUpdated: day('2026-05-01'), details: { ...NO_DETAILS, status: 'approved' } }),
      entry('held'),
      entry('queued'),
      entry('world', { ref: { type: 'world', id: 'world' } }),
    ];
    await store.saveIndex([...index, entry('delisted')], at);
    await store.saveIndex(index, later);
    await store.saveReleases({ type: 'module', id: 'held' }, [], { source: 'crawl', at });
    await store.requestCrawl([{ package: { type: 'module', id: 'queued' }, reason: 'request' }]);
    expect((await store.unwarmed()).map(ref => ref.id)).toEqual(['new', 'approved', 'old', 'undated']);
  });

  it('writes the entries of a large index in batches', async () => {
    const many = Array.from({ length: 1201 }, (_, index) => entry(`pkg-${String(index)}`));
    expect(await store.saveIndex(many, at)).toMatchObject({ added: 1201 });
    expect(await kept()).toHaveLength(1201);
  });
});

describe('drizzleStore, for plans', () => {
  const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
    ref: { type: 'module', id },
    lastUpdated: at,
    title: id,
    premium: false,
    archived: false,
    details: NO_DETAILS,
    ...change,
  });

  it("gives packages' titles, the listing's, else their own manifests', whatever their visibility", async () => {
    const own = { type: 'module', id: 'own' } as const;
    const untitled = { type: 'module', id: 'untitled' } as const;
    await store.saveIndex(
      [
        entry('midi-qol', { title: 'Midi <b>QOL</b>' }),
        entry('archived', { title: 'Archived', archived: true, details: { ...NO_DETAILS, status: 'archived' } }),
      ],
      at,
    );
    for (const ref of [MIDI, own, untitled])
      await store.saveReleases(ref, [{ ...loaded, package: ref }], { source: 'crawl', at });
    await store.saveOwnChecks(
      [
        { ref: own, outcome: 'read', version: '1.0.0', title: 'Its Own', changed: false },
        { ref: MIDI, outcome: 'read', version: '13.0.4', title: 'Not the listing’s', changed: false },
      ],
      at,
    );
    await db.execute(sql`update packages set visibility = 'private' where package_id = 'own'`);
    const titles = await store.titlesOf([
      MIDI,
      { type: 'module', id: 'archived' },
      own,
      untitled,
      { type: 'module', id: 'nobody' },
    ]);
    expect(titles).toEqual(
      new Map([
        ['module:midi-qol', 'Midi <b>QOL</b>'],
        ['module:archived', 'Archived'],
        ['module:own', 'Its Own'],
      ]),
    );
    expect(await store.titlesOf([])).toEqual(new Map());
  });
});

describe('the migration that keeps unlisted releases', () => {
  it('queues every package held for one crawl, keeping why a queued one was asked for', async () => {
    const MIGRATION = '0002_recrawl-for-unlisted';
    // The migrations before it, applied to a catalogue holding packages, then it.
    const source = new URL('../../../../drizzle', import.meta.url).pathname;
    const before = mkdtempSync(join(tmpdir(), 'migrations-'));
    try {
      cpSync(source, before, { recursive: true });
      const journal = JSON.parse(readFileSync(join(before, 'meta/_journal.json'), 'utf8')) as {
        entries: { tag: string }[];
      };
      journal.entries = journal.entries.slice(
        0,
        journal.entries.findIndex(entry => entry.tag === MIGRATION),
      );
      writeFileSync(join(before, 'meta/_journal.json'), JSON.stringify(journal));

      const client = new PGlite();
      const old = drizzle({ client, schema, casing: 'snake_case' });
      await migrate(old, { migrationsFolder: before });
      // Written as that schema had them: today's store writes columns later migrations add.
      await old.execute(
        sql`insert into packages (type, package_id, synced_at) values ('module', 'midi-qol', ${at.toISOString()}), ('system', 'dnd5e', ${at.toISOString()})`,
      );
      await old.execute(
        sql`insert into crawl_requests (type, package_id, reason) values ('module', 'midi-qol', 'request')`,
      );

      await migrate(old, { migrationsFolder: source });
      const queued = await old
        .select({ type: crawlRequests.type, packageId: crawlRequests.packageId, reason: crawlRequests.reason })
        .from(crawlRequests)
        .orderBy(crawlRequests.id);
      expect(queued).toEqual([
        { type: 'module', packageId: 'midi-qol', reason: 'request' },
        { type: 'system', packageId: 'dnd5e', reason: 'refresh' },
      ]);
      await client.close();
    } finally {
      rmSync(before, { recursive: true, force: true });
    }
  });
});

describe('the migration that drops unloadable forge versions', () => {
  it('removes the failed releases the listing does not offer, keeping those it does, and every loaded one', async () => {
    const MIGRATION = '0009_drop-unloadable-forge-versions';
    const source = new URL('../../../../drizzle', import.meta.url).pathname;
    const before = mkdtempSync(join(tmpdir(), 'migrations-'));
    try {
      cpSync(source, before, { recursive: true });
      const journal = JSON.parse(readFileSync(join(before, 'meta/_journal.json'), 'utf8')) as {
        entries: { tag: string }[];
      };
      journal.entries = journal.entries.slice(
        0,
        journal.entries.findIndex(entry => entry.tag === MIGRATION),
      );
      writeFileSync(join(before, 'meta/_journal.json'), JSON.stringify(journal));

      const client = new PGlite();
      const old = drizzle({ client, schema, casing: 'snake_case' });
      await migrate(old, { migrationsFolder: before });
      await old.execute(sql`insert into packages (type, package_id) values ('module', 'socketlib')`);
      const listing = JSON.stringify({ minimum: '13', verified: '13' });
      await old.execute(
        sql`insert into releases (package_ref, version, protected, origin, detail, load_failed, listing, source)
            select id, v.version, false, 'https://test', v.detail::release_detail, v.failed, v.listing::jsonb, 'crawl'
            from packages, (values
              ('1.1.4', 'loaded', false, null),
              ('1.0.5', 'listed', true, ${listing}),
              ('1.9.3.1', 'listed', true, null)
            ) as v(version, detail, failed, listing)`,
      );

      await migrate(old, { migrationsFolder: source });
      const kept = await old.select({ version: releases.version }).from(releases).orderBy(releases.version);
      expect(kept.map(({ version }) => version)).toEqual(['1.0.5', '1.1.4']);
      await client.close();
    } finally {
      rmSync(before, { recursive: true, force: true });
    }
  });
});

describe('the migration that crawls archived packages', () => {
  it('queues each package held as archived, keeping the reason of one already queued', async () => {
    const MIGRATION = '0010_crawl-archived-packages';
    const source = new URL('../../../../drizzle', import.meta.url).pathname;
    const before = mkdtempSync(join(tmpdir(), 'migrations-'));
    try {
      cpSync(source, before, { recursive: true });
      const journal = JSON.parse(readFileSync(join(before, 'meta/_journal.json'), 'utf8')) as {
        entries: { tag: string }[];
      };
      journal.entries = journal.entries.slice(
        0,
        journal.entries.findIndex(entry => entry.tag === MIGRATION),
      );
      writeFileSync(join(before, 'meta/_journal.json'), JSON.stringify(journal));

      const client = new PGlite();
      const old = drizzle({ client, schema, casing: 'snake_case' });
      await migrate(old, { migrationsFolder: before });
      await old.execute(
        sql`insert into packages (type, package_id, unavailable) values
              ('module', '_mathjs', 'archived'), ('module', 'old', 'archived'), ('module', 'lost', 'gone'),
              ('module', 'midi-qol', null)`,
      );
      await old.execute(sql`insert into crawl_requests (type, package_id, reason) values ('module', 'old', 'request')`);

      await migrate(old, { migrationsFolder: source });
      const queued = await old
        .select({ packageId: crawlRequests.packageId, reason: crawlRequests.reason })
        .from(crawlRequests)
        .orderBy(crawlRequests.packageId);
      expect(queued).toEqual([
        { packageId: '_mathjs', reason: 'refresh' },
        { packageId: 'old', reason: 'request' },
      ]);
      await client.close();
    } finally {
      rmSync(before, { recursive: true, force: true });
    }
  });
});
