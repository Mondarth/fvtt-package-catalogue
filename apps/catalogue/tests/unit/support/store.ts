import { vi } from 'vitest';

import type { CatalogueStore } from '../../../src/lib/server/store/types.js';

/** A store whose every method is a mock, answering as an empty catalogue unless told otherwise. */
export function mockStore(): { [K in keyof CatalogueStore]: ReturnType<typeof vi.fn<CatalogueStore[K]>> } {
  return {
    ping: vi.fn<CatalogueStore['ping']>().mockResolvedValue(undefined),
    status: vi
      .fn<CatalogueStore['status']>()
      .mockResolvedValue({ packages: 0, releases: 0, asOf: null, consistency: null }),
    releasesOf: vi.fn<CatalogueStore['releasesOf']>().mockResolvedValue(undefined),
    releasesOfEach: vi.fn<CatalogueStore['releasesOfEach']>().mockResolvedValue(new Map()),
    saveReleases: vi.fn<CatalogueStore['saveReleases']>().mockResolvedValue(undefined),
    saveUnavailable: vi.fn<CatalogueStore['saveUnavailable']>().mockResolvedValue(undefined),
    coreReleases: vi.fn<CatalogueStore['coreReleases']>().mockResolvedValue([]),
    saveCoreReleases: vi.fn<CatalogueStore['saveCoreReleases']>().mockResolvedValue(undefined),
    gapsOf: vi.fn<CatalogueStore['gapsOf']>().mockResolvedValue([]),
    recordGaps: vi.fn<CatalogueStore['recordGaps']>().mockResolvedValue(undefined),
    requestCrawl: vi.fn<CatalogueStore['requestCrawl']>().mockResolvedValue(undefined),
    nextCrawl: vi.fn<CatalogueStore['nextCrawl']>().mockResolvedValue(undefined),
    finishCrawl: vi.fn<CatalogueStore['finishCrawl']>().mockResolvedValue(undefined),
    deferCrawl: vi.fn<CatalogueStore['deferCrawl']>().mockResolvedValue(undefined),
    replaceGaps: vi.fn<CatalogueStore['replaceGaps']>().mockResolvedValue(undefined),
    declaredManifests: vi.fn<CatalogueStore['declaredManifests']>().mockResolvedValue([]),
    detailsOf: vi.fn<CatalogueStore['detailsOf']>().mockResolvedValue(new Map()),
    listing: vi.fn<CatalogueStore['listing']>().mockResolvedValue([]),
    listingStamp: vi
      .fn<CatalogueStore['listingStamp']>()
      .mockResolvedValue({ count: 0, changedAt: null, stars: { total: 0, latest: null } }),
    privateOf: vi.fn<CatalogueStore['privateOf']>().mockResolvedValue(new Set()),
    titlesOf: vi.fn<CatalogueStore['titlesOf']>().mockResolvedValue(new Map()),
    starCounts: vi.fn<CatalogueStore['starCounts']>().mockResolvedValue(new Map()),
    starredOf: vi.fn<CatalogueStore['starredOf']>().mockResolvedValue(new Set()),
    setStar: vi.fn<CatalogueStore['setStar']>().mockResolvedValue(0),
    favouritesOf: vi.fn<CatalogueStore['favouritesOf']>().mockResolvedValue([]),
    userIdsWithData: vi.fn<CatalogueStore['userIdsWithData']>().mockResolvedValue([]),
    deleteUserData: vi
      .fn<CatalogueStore['deleteUserData']>()
      .mockResolvedValue({ savedFilters: 0, projects: 0, stars: 0, favourites: 0 }),
    setFavourite: vi.fn<CatalogueStore['setFavourite']>().mockResolvedValue(undefined),
    adminPackages: vi.fn<CatalogueStore['adminPackages']>().mockResolvedValue({ packages: [], total: 0 }),
    setVisibility: vi.fn<CatalogueStore['setVisibility']>().mockResolvedValue(undefined),
    adminAudit: vi.fn<CatalogueStore['adminAudit']>().mockResolvedValue([]),
    savedFilters: vi.fn<CatalogueStore['savedFilters']>().mockResolvedValue([]),
    saveFilter: vi
      .fn<CatalogueStore['saveFilter']>()
      .mockImplementation((_user, filter) => Promise.resolve({ id: 1, ...filter })),
    renameFilter: vi.fn<CatalogueStore['renameFilter']>().mockResolvedValue(true),
    deleteFilter: vi.fn<CatalogueStore['deleteFilter']>().mockResolvedValue(true),
    deletedFilters: vi.fn<CatalogueStore['deletedFilters']>().mockResolvedValue([]),
    restoreFilter: vi.fn<CatalogueStore['restoreFilter']>().mockResolvedValue(true),
    projects: vi.fn<CatalogueStore['projects']>().mockResolvedValue([]),
    createProject: vi
      .fn<CatalogueStore['createProject']>()
      .mockImplementation((_user, project) => Promise.resolve({ id: 1, ...project, hypotheticals: [] })),
    updateProject: vi.fn<CatalogueStore['updateProject']>().mockResolvedValue(true),
    deleteProject: vi.fn<CatalogueStore['deleteProject']>().mockResolvedValue(true),
    restoreProject: vi.fn<CatalogueStore['restoreProject']>().mockResolvedValue(true),
    deletedProjects: vi.fn<CatalogueStore['deletedProjects']>().mockResolvedValue([]),
    createHypothetical: vi
      .fn<CatalogueStore['createHypothetical']>()
      .mockImplementation((_user, _project, hypothetical) => Promise.resolve({ id: 1, ...hypothetical, plan: null })),
    updateHypothetical: vi.fn<CatalogueStore['updateHypothetical']>().mockResolvedValue(true),
    deleteHypothetical: vi.fn<CatalogueStore['deleteHypothetical']>().mockResolvedValue(true),
    restoreHypothetical: vi.fn<CatalogueStore['restoreHypothetical']>().mockResolvedValue(true),
    deletedHypotheticals: vi.fn<CatalogueStore['deletedHypotheticals']>().mockResolvedValue([]),
    browseReleases: vi.fn<CatalogueStore['browseReleases']>().mockResolvedValue([]),
    unknownOf: vi.fn<CatalogueStore['unknownOf']>().mockImplementation(refs => Promise.resolve([...refs])),
    startRun: vi.fn<CatalogueStore['startRun']>().mockResolvedValue(1),
    finishRun: vi.fn<CatalogueStore['finishRun']>().mockResolvedValue(undefined),
    lastSuccess: vi.fn<CatalogueStore['lastSuccess']>().mockResolvedValue(null),
    heldPackages: vi.fn<CatalogueStore['heldPackages']>().mockResolvedValue([]),
    ownChecksDue: vi.fn<CatalogueStore['ownChecksDue']>().mockResolvedValue([]),
    saveOwnChecks: vi.fn<CatalogueStore['saveOwnChecks']>().mockResolvedValue(undefined),
    consistencyInputs: vi.fn<CatalogueStore['consistencyInputs']>().mockResolvedValue({ indexed: [], held: [] }),
    saveConsistency: vi.fn<CatalogueStore['saveConsistency']>().mockResolvedValue(undefined),
    unwarmed: vi.fn<CatalogueStore['unwarmed']>().mockResolvedValue([]),
    saveListings: vi.fn<CatalogueStore['saveListings']>().mockResolvedValue(undefined),
    saveIndex: vi.fn<CatalogueStore['saveIndex']>().mockResolvedValue({ added: 0, changed: 0, delisted: 0 }),
  };
}
