import type { CoreRelease, Release, SourceGap } from '@mondarth/fvtt-package-catalogue-contract';
import type { IndexEntry, ListingDetails } from '../../src/lib/server/refresh.js';

/** A package the database is seeded with. */
export const SEEDED = { type: 'module', id: 'e2e-module' } as const;

export const SEEDED_AT = new Date('2026-10-24T09:00:00.000Z');

export const SEEDED_RELEASES: Release[] = [
  {
    package: SEEDED,
    version: '1.0.0',
    compatibility: { minimum: '13', verified: '14' },
    relationships: {
      requires: [{ package: { type: 'module', id: 'lib-wrapper' }, compatibility: { minimum: '1.12.0' } }],
      systems: [{ package: { type: 'system', id: 'dnd5e' }, compatibility: {} }],
      conflicts: [],
      recommends: [],
    },
    manifest: 'https://example.com/e2e-module/module.json',
    download: 'https://example.com/e2e-module/1.0.0.zip',
    protected: false,
    origin: 'https://example.com/e2e-module/module.json',
    detail: 'loaded',
  },
  {
    package: SEEDED,
    version: '1.1.0',
    compatibility: { minimum: '14' },
    relationships: { requires: [], systems: [], conflicts: [], recommends: [] },
    protected: false,
    origin: 'https://r2.foundryvtt.com/package-api-public/e2e-module.json',
    detail: 'listed',
  },
];

/** Foundry VTT's builds the database is seeded with, oldest first. */
export const SEEDED_CORE: CoreRelease[] = [
  { version: '13.351', generation: 13, channel: 'stable' },
  { version: '14.368', generation: 14, channel: 'stable' },
];

/** What Foundry VTT's index offers, as the catalogue is browsed by: the seeded package, and the game system it is for. */
const LISTED: ListingDetails = {
  summary: 'A module the end-to-end tests are seeded with.',
  author: { name: 'Mondarth', username: null },
  provider: null,
  url: 'https://example.com/e2e-module',
  marketplaceUrl: null,
  tags: ['tools'],
  systems: ['dnd5e'],
  exclusive: false,
  status: 'approved',
  latestVersion: null,
  versions: [
    {
      version: '1.1.0',
      minimum: '14',
      maximum: null,
      verified: null,
      manifest: 'https://example.com/e2e-module/module.json',
      notes: null,
    },
  ],
};

export const SEEDED_INDEX: IndexEntry[] = [
  { ref: SEEDED, lastUpdated: SEEDED_AT, title: 'E2E module', premium: false, archived: false, details: LISTED },
  {
    ref: { type: 'system', id: 'dnd5e' },
    lastUpdated: SEEDED_AT,
    title: 'Dungeons & Dragons Fifth Edition',
    premium: false,
    archived: false,
    details: {
      ...LISTED,
      summary: null,
      url: null,
      tags: [],
      systems: [],
      versions: [{ version: '5.2.4', minimum: '13', maximum: null, verified: '14', manifest: null, notes: null }],
    },
  },
];

/** What a source could not fetch for the seeded package. */
export const SEEDED_GAPS: SourceGap[] = [
  {
    source: 'manifest',
    url: 'https://r2.foundryvtt.com/package-api-public/e2e-module.json',
    reason: 'http',
    status: 404,
    package: 'module:e2e-module',
    version: '1.1.0',
  },
];
