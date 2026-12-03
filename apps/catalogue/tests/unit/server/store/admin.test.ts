import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { drizzleStore } from '../../../../src/lib/server/store/drizzle.js';
import { NO_DETAILS } from '../../support/index-entry.js';
import { testDatabase } from '../../support/pglite.js';

import type { PackageRef, Release } from '@mondarth/fvtt-package-catalogue-contract';
import type { IndexEntry } from '../../../../src/lib/server/refresh.js';
import type { CatalogueStore } from '../../../../src/lib/server/store/types.js';

const at = new Date('2026-12-03T09:00:00.000Z');
const later = new Date('2026-12-03T10:00:00.000Z');

const ref = (id: string): PackageRef => ({ type: 'module', id });

const release = (id: string, manifest = `https://github.com/someone/${id}/releases/latest/download/module.json`) =>
  ({
    package: ref(id),
    version: '1.0.0',
    compatibility: {},
    relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
    manifest,
    protected: false,
    origin: manifest,
    detail: 'loaded',
  }) satisfies Release;

const entry = (id: string, change: Partial<IndexEntry> = {}): IndexEntry => ({
  ref: ref(id),
  lastUpdated: at,
  title: id.toUpperCase(),
  premium: false,
  archived: false,
  details: NO_DETAILS,
  ...change,
});

let store: CatalogueStore;
let close: () => Promise<void>;

beforeEach(async () => {
  let db;
  ({ db, close } = await testDatabase());
  store = drizzleStore(db);
});

afterEach(async () => {
  await close();
});

/** Its own manifest, read by the worker from where it is. */
const ownRead = (id: string, manifestUrl: string, title?: string) =>
  store.saveOwnChecks(
    [
      {
        ref: ref(id),
        outcome: 'read',
        version: '1.0.0',
        manifestUrl,
        ...(title !== undefined && { title }),
        changed: false,
      },
    ],
    at,
  );

/**
 * The catalogue as an admin finds it: midi-qol on the listing; babonus archived there; gone delisted; emma never listed,
 * its manifest on GitHub; home-brew never listed, its manifest on a server of its own; dice listed, never crawled.
 */
async function aCatalogue(): Promise<void> {
  await store.saveIndex(
    [
      entry('midi-qol', { title: 'Midi QOL' }),
      entry('babonus', { archived: true, details: { ...NO_DETAILS, status: 'archived' } }),
      entry('gone'),
      entry('dice'),
    ],
    at,
  );
  // Listed no more: delisted.
  await store.saveIndex(
    [
      entry('midi-qol', { title: 'Midi QOL' }),
      entry('babonus', { archived: true, details: { ...NO_DETAILS, status: 'archived' } }),
      entry('dice'),
    ],
    later,
  );
  for (const id of ['midi-qol', 'babonus', 'gone', 'emma', 'home-brew'])
    await store.saveReleases(ref(id), [release(id)], { source: 'crawl', at });
  await ownRead('emma', 'https://raw.githubusercontent.com/Mondarth/EMMA/main/packages/module/module.json', 'EMMA');
  await ownRead('home-brew', 'https://foundry.example.org/home-brew/module.json');
}

const admin = { actorId: 'user-ada', note: null, requestId: 'req-1' };

describe('drizzleStore, for admins', () => {
  it('finds every package the catalogue knows, whatever its visibility, by its ID', async () => {
    await aCatalogue();
    await store.setVisibility(ref('home-brew'), 'private', admin);
    const found = await store.adminPackages({ search: '', limit: 25, offset: 0 });
    expect(found.total).toBe(6);
    expect(found.packages).toEqual([
      {
        ref: ref('babonus'),
        title: 'BABONUS',
        listing: 'archived',
        ownManifestUrl: null,
        visibility: null,
        effective: 'protected',
      },
      {
        ref: ref('dice'),
        title: 'DICE',
        listing: 'offered',
        ownManifestUrl: null,
        visibility: null,
        effective: 'public',
      },
      {
        ref: ref('emma'),
        title: 'EMMA',
        listing: 'absent',
        ownManifestUrl: 'https://raw.githubusercontent.com/Mondarth/EMMA/main/packages/module/module.json',
        visibility: null,
        effective: 'public',
      },
      {
        ref: ref('gone'),
        title: 'GONE',
        listing: 'delisted',
        ownManifestUrl: null,
        visibility: null,
        effective: 'protected',
      },
      {
        ref: ref('home-brew'),
        title: null,
        listing: 'absent',
        ownManifestUrl: 'https://foundry.example.org/home-brew/module.json',
        visibility: 'private',
        effective: 'private',
      },
      {
        ref: ref('midi-qol'),
        title: 'Midi QOL',
        listing: 'offered',
        ownManifestUrl: null,
        visibility: null,
        effective: 'public',
      },
    ]);
  });

  it('searches IDs and titles, filters by visibility and by whether it was set, and pages', async () => {
    await aCatalogue();
    await store.setVisibility(ref('home-brew'), 'private', admin);
    await store.setVisibility(ref('midi-qol'), 'public', admin);
    const ids = async (query: Partial<Parameters<CatalogueStore['adminPackages']>[0]>) =>
      (await store.adminPackages({ search: '', limit: 25, offset: 0, ...query })).packages.map(pkg => pkg.ref.id);
    // Any case, any part, of the ID or the title; and what a search means by its wildcards, taken as written.
    expect(await ids({ search: 'MIDI' })).toEqual(['midi-qol']);
    expect(await ids({ search: 'qol' })).toEqual(['midi-qol']);
    expect(await ids({ search: 'emma' })).toEqual(['emma']);
    expect(await ids({ search: '%' })).toEqual([]);
    expect(await ids({ visibility: 'protected' })).toEqual(['babonus', 'gone']);
    expect(await ids({ visibility: 'public' })).toEqual(['dice', 'emma', 'midi-qol']);
    expect(await ids({ set: true })).toEqual(['home-brew', 'midi-qol']);
    expect(await ids({ set: false, visibility: 'public' })).toEqual(['dice', 'emma']);
    const second = await store.adminPackages({ search: '', limit: 4, offset: 4 });
    expect(second).toMatchObject({ total: 6, packages: [{ ref: ref('home-brew') }, { ref: ref('midi-qol') }] });
  });

  it('sets a visibility, and clears it, each change recorded with who, why and what it was', async () => {
    await aCatalogue();
    expect(await store.setVisibility(ref('emma'), 'protected', { ...admin, note: ' Not yet ' })).toEqual({
      before: null,
      after: 'protected',
    });
    expect((await store.listing()).some(pkg => pkg.ref.id === 'emma')).toBe(false);
    // The listing's answer changes with it.
    expect((await store.listingStamp('module')).changedAt?.getTime()).toBeGreaterThan(later.getTime());

    expect(await store.setVisibility(ref('emma'), null, { ...admin, requestId: 'req-2' })).toEqual({
      before: 'protected',
      after: null,
    });
    expect((await store.listing()).some(pkg => pkg.ref.id === 'emma')).toBe(true);

    const trail = await store.adminAudit({ subject: 'module:emma', limit: 10 });
    expect(trail).toMatchObject([
      {
        actorId: 'user-ada',
        action: 'package.set-visibility',
        subject: 'module:emma',
        before: { visibility: 'protected' },
        after: { visibility: null },
        note: null,
        requestId: 'req-2',
      },
      {
        actorId: 'user-ada',
        action: 'package.set-visibility',
        subject: 'module:emma',
        before: { visibility: null },
        after: { visibility: 'protected' },
        // Trimmed.
        note: 'Not yet',
        requestId: 'req-1',
      },
    ]);
    expect(trail[0]?.at).toBeInstanceOf(Date);
    // Of every package, newest first, as many as asked.
    await store.setVisibility(ref('babonus'), 'public', admin);
    expect((await store.adminAudit({ limit: 2 })).map(row => row.subject)).toEqual(['module:babonus', 'module:emma']);
  });

  it('records what it was before, set, rather than its default', async () => {
    await aCatalogue();
    await store.setVisibility(ref('emma'), 'private', admin);
    await store.setVisibility(ref('emma'), 'public', admin);
    const [newest] = await store.adminAudit({ subject: 'module:emma', limit: 1 });
    expect(newest).toMatchObject({ before: { visibility: 'private' }, after: { visibility: 'public' } });
  });

  it('sets the visibility of a package only listed, never crawled, and of none the catalogue does not know', async () => {
    await aCatalogue();
    expect(await store.setVisibility(ref('dice'), 'protected', admin)).toEqual({ before: null, after: 'protected' });
    expect((await store.listing()).some(pkg => pkg.ref.id === 'dice')).toBe(false);
    expect((await store.adminPackages({ search: 'dice', limit: 25, offset: 0 })).packages).toMatchObject([
      { ref: ref('dice'), listing: 'offered', visibility: 'protected', effective: 'protected' },
    ]);

    expect(await store.setVisibility(ref('nobody'), 'public', admin)).toBeUndefined();
    expect(await store.adminAudit({ subject: 'module:nobody', limit: 10 })).toEqual([]);
    // A world is not a package the catalogue lists.
    expect(await store.setVisibility({ type: 'world', id: 'dice' }, 'public', admin)).toBeUndefined();
  });
});
