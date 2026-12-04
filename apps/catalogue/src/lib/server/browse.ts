/**
 * Browsing the catalogue, on the server: an index of every package Foundry VTT's listing offers, with each of its
 * versions the catalogue knows, from the listing and from the releases it holds, made once and kept a while; the page
 * of them a search and its filters find; and a release's details, from its manifest when it has been read, and else
 * from the listing, asking for it to be crawled.
 *
 * Which versions of Foundry VTT and of a game system a release works with is read as `@mondarth/fvtt-resolver` reads
 * it, and so as EMMA does: a generation, such as `13`, at either end of a range is all its builds.
 */
import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import { coreRange, foundryOrder, rangeOps, relationshipRange } from '@mondarth/fvtt-resolver';

import type { PackageRef, Release } from '@mondarth/fvtt-package-catalogue-contract';
import type { Range } from '@mondarth/fvtt-resolver';
import type {
  BrowseEntry,
  BrowseFilters,
  BrowseResults,
  FilterOptions,
  ReleaseDetails,
  Requirement,
} from '../browse.js';
import type { RequiredModule } from '../projects.js';
import type { BrowseRelease, CatalogueStore, ListedEntry } from './store/types.js';

/** How many packages a page of the results shows. */
export const PAGE_SIZE = 25;

/** How long the index is kept before it is made again, in milliseconds: the listing and the crawls change it slowly. */
export const INDEX_MAX_AGE = 60_000;

const ops = rangeOps(foundryOrder);

/** A version of a package, as it is browsed. */
interface IndexedVersion {
  readonly version: string;
  /** The Foundry VTT versions it works with. */
  readonly core: Range;
  /** Whether it was read from its manifest: only then are its game systems' versions known. */
  readonly loaded: boolean;
  /** Whether it is not on Foundry's package listing, its author having published it elsewhere ahead of the listing. */
  readonly unlisted: boolean;
  /**
   * The game systems it declares, if it was read, each with the versions it admits (`undefined` if unreadable), and
   * those versions as declared.
   */
  readonly systems: readonly {
    readonly id: string;
    readonly range: Range | undefined;
    readonly minimum: string | null;
    readonly maximum: string | null;
  }[];
  /** What the listing gives of it, for its details while its manifest has not been read. */
  readonly listed: {
    readonly minimum: string | null;
    readonly verified: string | null;
    readonly maximum: string | null;
  };
  readonly manifest: string | null;
  readonly notes: string | null;
}

/** A package, as it is browsed. */
interface IndexedPackage {
  /** What the list shows of it: changed in place as its stars are (`noteStars`), all else as the index was made. */
  entry: Omit<BrowseEntry, 'versions'>;
  /** The game systems the listing says it is for. */
  readonly listedSystems: readonly string[];
  /** Its own page. */
  readonly url: string | null;
  /** Its versions, newest first. */
  readonly versions: readonly IndexedVersion[];
  /** What a search looks in, lower-cased: its ID, title, author and summary. */
  readonly text: string;
}

/** Every package that can be browsed, and what the filters offer. */
export interface BrowseIndex {
  readonly packages: readonly IndexedPackage[];
  /** Each package by its key. */
  readonly byKey: ReadonlyMap<string, IndexedPackage>;
  readonly options: FilterOptions;
}

/** The characters HTML's named references the listing uses most stand for. */
const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * Plain text from the listing's, which gives some of it as HTML: its tags left out, its character references read.
 * @param html - The listing's text
 * @returns The text
 */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (reference, name: string) => {
      if (name.startsWith('#')) {
        const code = name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1));
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : reference;
      }
      return NAMED[name.toLowerCase()] ?? reference;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A compatibility block, leaving out what it does not give.
 * @param minimum - Its oldest version
 * @param maximum - Its newest version
 * @returns The block, as the resolver reads it
 */
const bounds = (minimum: string | null, maximum: string | null): { minimum?: string; maximum?: string } => ({
  ...(minimum === null || minimum === '' ? {} : { minimum }),
  ...(maximum === null || maximum === '' ? {} : { maximum }),
});

/**
 * Two versions, the newer first, in Foundry VTT's order, which reads any version as it is given.
 * @param a - One
 * @param b - The other
 * @returns Negative when `a` is the newer
 */
const newestFirst = (a: string, b: string): number => foundryOrder.compare(b, a);

/**
 * A package's versions: those the listing gives, and those the catalogue holds, a version read from its manifest
 * taking the place of the listing's of it.
 * @param entry - The listing's entry
 * @param held - The releases held of it
 * @returns Its versions, newest first
 */
function versionsOf(entry: ListedEntry, held: readonly BrowseRelease[]): IndexedVersion[] {
  const versions = new Map<string, IndexedVersion>();
  for (const listed of entry.versions)
    versions.set(listed.version, {
      version: listed.version,
      core: coreRange(bounds(listed.minimum, listed.maximum)),
      loaded: false,
      unlisted: false,
      systems: [],
      listed: { minimum: listed.minimum, verified: listed.verified, maximum: listed.maximum },
      manifest: listed.manifest,
      notes: listed.notes,
    });
  for (const release of held) {
    const known = versions.get(release.version);
    // A release only listed adds a version the listing no longer gives, but tells no more of one it does.
    if (!release.loaded && known !== undefined) continue;
    versions.set(release.version, {
      version: release.version,
      core: coreRange(bounds(release.minimum, release.maximum)),
      loaded: release.loaded,
      unlisted: release.unlisted,
      systems: release.systems.map(({ id, minimum, maximum }) => ({
        id,
        range: relationshipRange(foundryOrder, bounds(minimum, maximum), 'foundry'),
        minimum,
        maximum,
      })),
      listed: known?.listed ?? { minimum: release.minimum, verified: release.verified, maximum: release.maximum },
      manifest: known?.manifest ?? null,
      notes: known?.notes ?? null,
    });
  }
  return [...versions.values()].sort((a, b) => newestFirst(a.version, b.version));
}

/**
 * Make the index, from the listing, the releases held, and Foundry VTT's builds.
 * @param listing - The packages the listing offers
 * @param held - Every release held
 * @param generations - Foundry VTT's generations
 * @returns The index
 */
export function buildIndex(
  listing: readonly ListedEntry[],
  held: readonly BrowseRelease[],
  generations: readonly number[],
  stars: ReadonlyMap<string, number> = new Map(),
): BrowseIndex {
  const heldOf = Map.groupBy(held, release => packageKey(release.package));
  const packages = listing
    .flatMap((listed): IndexedPackage[] => {
      // The listing offers modules and systems; what else it may come to offer is not browsed.
      if (listed.ref.type !== 'module' && listed.ref.type !== 'system') return [];
      const title = plainText(listed.title ?? '') || listed.ref.id;
      const summary = listed.summary === null ? null : plainText(listed.summary) || null;
      const author = listed.author === null ? null : plainText(listed.author) || null;
      return [
        {
          entry: {
            type: listed.ref.type,
            id: listed.ref.id,
            title,
            author,
            summary,
            tags: listed.tags,
            premium: listed.premium,
            listed: listed.listed,
            stars: stars.get(packageKey(listed.ref)) ?? 0,
          },
          listedSystems: listed.systems,
          url: listed.url,
          versions: versionsOf(listed, heldOf.get(packageKey(listed.ref)) ?? []),
          text: [listed.ref.id, title, author ?? '', summary ?? ''].join('\n').toLowerCase(),
        },
      ];
    })
    // By title, as a reader would look one up: from its first letter or digit, so that neither what comes before it,
    // as "(Discontinued)" or an emoji, nor case nor punctuation counts.
    .sort((a, b) =>
      sortKey(a.entry.title).localeCompare(sortKey(b.entry.title), 'en', {
        sensitivity: 'base',
        ignorePunctuation: true,
      }),
    );
  const tagCounts = new Map<string, number>();
  for (const { entry } of packages) for (const tag of entry.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
  return {
    packages,
    byKey: new Map(packages.map(pkg => [packageKey(pkg.entry), pkg])),
    options: {
      generations: [...new Set(generations)].sort((a, b) => b - a),
      systems: packages
        .filter(({ entry }) => entry.type === 'system')
        .map(({ entry }) => ({ id: entry.id, title: entry.title })),
      tags: [...tagCounts]
        .map(([id, count]) => ({ id, count }))
        .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id)),
    },
  };
}

/**
 * A title, as it is sorted by: from its first letter or digit, or whole if it has none.
 * @param title - The title
 * @returns What it sorts by
 */
const sortKey = (title: string): string => title.replace(/^[^\p{L}\p{N}]+(?=[\p{L}\p{N}])/u, '');

/** The index made, by store, and when: kept for `INDEX_MAX_AGE`, and made once however many ask for it meanwhile. */
const indexes = new WeakMap<CatalogueStore, { readonly at: number; readonly index: Promise<BrowseIndex> }>();

/**
 * The index, as kept, or made again if it is older than `INDEX_MAX_AGE`.
 * @param store - The catalogue
 * @param now - The time now, in milliseconds
 * @returns The index
 */
export function browseIndex(store: CatalogueStore, now = Date.now()): Promise<BrowseIndex> {
  const kept = indexes.get(store);
  if (kept !== undefined && now - kept.at < INDEX_MAX_AGE) return kept.index;
  const index = Promise.all([store.listing(), store.browseReleases(), store.coreReleases(), store.starCounts()]).then(
    ([listing, held, core, stars]) =>
      buildIndex(
        listing,
        held,
        core.map(release => release.generation),
        stars,
      ),
  );
  indexes.set(store, { at: now, index });
  // One that fails is not kept, so that the next asks again.
  index.catch(() => {
    if (indexes.get(store)?.index === index) indexes.delete(store);
  });
  return index;
}

/**
 * Counts a package's stars as they are now, in the index kept, at once: given or taken back, a star is so in the
 * search's order straight away, as in what it shows, not when the index is next made. One being made counts it once it
 * is, as it may have read the stars before the star was saved. A package the index does not hold is left out.
 *
 * @param store - The catalogue, whose index it is
 * @param ref - The package
 * @param count - Its stars now
 */
export function noteStars(store: CatalogueStore, ref: PackageRef, count: number): void {
  const kept = indexes.get(store);
  if (kept === undefined) return;
  kept.index.then(
    index => {
      const pkg = index.byKey.get(packageKey(ref));
      if (pkg !== undefined) pkg.entry = { ...pkg.entry, stars: count };
    },
    // One that failed is not kept, and has no stars to count.
    () => undefined,
  );
}

/**
 * How well a package meets a search: lower is better.
 * @param pkg - The package
 * @param query - The search, lower-cased
 * @returns 0 for its ID or title, 1 for a title that starts with it, 2 for one that has it, 3 for the rest
 */
function rank(pkg: IndexedPackage, query: string): number {
  const title = pkg.entry.title.toLowerCase();
  if (pkg.entry.id.toLowerCase() === query || title === query) return 0;
  if (title.startsWith(query)) return 1;
  return title.includes(query) ? 2 : 3;
}

/**
 * The page of the packages that meet a search and its filters, each with the versions of it that meet them, newest
 * first. A package with no version that does is left out.
 *
 * A game system chosen keeps the modules that declare it, by the listing or by a manifest, and that game system
 * itself; its versions keep, of a module's releases read from their manifests, those whose declared versions of it
 * meet them, and of its others, every one, as their versions of it are not known.
 * @param index - The index
 * @param filters - The search and filters
 * @param page - Which page, from 1
 * @returns The page
 */
export function searchIndex(index: BrowseIndex, filters: BrowseFilters, page: number): BrowseResults {
  const words = filters.query.toLowerCase().split(/\s+/).filter(Boolean);
  const core =
    filters.coreMin === '' && filters.coreMax === '' ? undefined : coreRange(bounds(filters.coreMin, filters.coreMax));
  const system = filters.system.toLowerCase();
  // A version such as `5` is every 5.x, as one would mean it in a filter.
  const systemVersions =
    system === '' || (filters.systemMin === '' && filters.systemMax === '')
      ? undefined
      : relationshipRange(foundryOrder, bounds(filters.systemMin, filters.systemMax), 'prefix');

  /** Whether a version of a package works with the game system chosen, and those of its versions chosen. */
  const meetsSystem = (pkg: IndexedPackage, version: IndexedVersion): boolean => {
    if (system === '') return true;
    if (pkg.entry.type === 'system')
      return systemVersions === undefined || ops.contains(systemVersions, version.version);
    if (!version.loaded) return pkg.listedSystems.includes(system);
    const declared = version.systems.find(({ id }) => id === system);
    if (declared === undefined) return false;
    return (
      systemVersions === undefined || declared.range === undefined || !ops.isDisjoint(declared.range, systemVersions)
    );
  };

  const found = index.packages.flatMap(pkg => {
    const { entry } = pkg;
    if (filters.type !== 'all' && entry.type !== filters.type) return [];
    if (!words.every(word => pkg.text.includes(word))) return [];
    if (filters.tags.length > 0) {
      const has = (tag: string) => entry.tags.includes(tag);
      if (filters.tagMatch === 'all' ? !filters.tags.every(has) : !filters.tags.some(has)) return [];
    }
    if (system !== '' && entry.type === 'system' && entry.id !== system) return [];
    const versions = pkg.versions
      .filter(version => core === undefined || !ops.isDisjoint(version.core, core))
      .filter(version => meetsSystem(pkg, version))
      .map(version => version.version);
    return versions.length === 0 ? [] : [{ pkg, entry: { ...entry, versions } }];
  });
  const query = words.join(' ');
  // The index is in title order; a search puts what it names first.
  if (query !== '') found.sort((a, b) => rank(a.pkg, query) - rank(b.pkg, query));
  // The most starred first, if asked: of as many stars, as they were (Array.prototype.sort is stable).
  if (filters.sort === 'stars') found.sort((a, b) => b.pkg.entry.stars - a.pkg.entry.stars);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const shown = Math.min(page, pages);
  return {
    entries: found.slice((shown - 1) * PAGE_SIZE, shown * PAGE_SIZE).map(({ entry }) => entry),
    total: found.length,
    page: shown,
    pages,
    // Which the user starred is theirs, not the index's: the routes say.
    starred: null,
  };
}

/**
 * A package a release relates to, as its details show it: titled, if the catalogue has its title.
 * @param index - The index, for titles
 * @param relationship - The relationship
 * @returns The requirement
 */
const requirementOf = (
  index: BrowseIndex,
  { package: ref, compatibility }: Release['relationships']['requires'][number],
): Requirement => ({
  type: ref.type === 'system' ? 'system' : 'module',
  id: ref.id,
  title: index.byKey.get(packageKey(ref))?.entry.title ?? null,
  minimum: compatibility.minimum ?? null,
  verified: compatibility.verified ?? null,
  maximum: compatibility.maximum ?? null,
});

/**
 * A release's details: from its manifest, if the catalogue has read it; else from the listing, and, if the catalogue
 * holds nothing of the package yet, it is asked to crawl it, so that they follow.
 * @param store - The catalogue
 * @param index - The index
 * @param ref - The package
 * @param version - Which version
 * @returns Its details, or `undefined` if the catalogue knows no such version
 */
export async function releaseDetails(
  store: CatalogueStore,
  index: BrowseIndex,
  ref: PackageRef,
  version: string,
): Promise<ReleaseDetails | undefined> {
  const pkg = index.byKey.get(packageKey(ref));
  const known = pkg?.versions.find(candidate => candidate.version === version);
  if (pkg === undefined || known === undefined) return undefined;
  const held = await store.releasesOf(ref);
  const release = held?.releases.find(candidate => candidate.version === version && candidate.detail === 'loaded');
  if (release !== undefined)
    return {
      version,
      compatibility: {
        minimum: release.compatibility.minimum ?? null,
        verified: release.compatibility.verified ?? null,
        maximum: release.compatibility.maximum ?? null,
      },
      systems: release.relationships.systems.map(system => requirementOf(index, system)),
      requires: release.relationships.requires.map(required => requirementOf(index, required)),
      manifest: release.versionManifest ?? release.manifest ?? known.manifest,
      download: release.download ?? null,
      notes: known.notes,
      url: pkg.url,
      declared: true,
      crawling: false,
    };
  // Never crawled, it is now; crawled, and this version not read, there is nothing more to wait for.
  const crawling = held === undefined;
  if (crawling) await store.requestCrawl([{ package: ref, reason: 'request' }]);
  return {
    version,
    compatibility: known.listed,
    systems: pkg.listedSystems.map(id => ({
      type: 'system',
      id,
      title: index.byKey.get(packageKey({ type: 'system', id }))?.entry.title ?? null,
      minimum: null,
      verified: null,
      maximum: null,
    })),
    requires: [],
    manifest: known.manifest,
    download: null,
    notes: known.notes,
    url: pkg.url,
    declared: false,
    crawling,
  };
}

/** The most modules followed from one: more is no setup's, and only a burden. */
export const MOST_REQUIRED = 50;

/**
 * The modules a release of a package needs, and those they need in turn, each at the newest version the catalogue knows
 * that the need admits: what a project takes in with the package. Only what releases read from their manifests
 * declare is known; a module the catalogue does not list, or of no version admitted, is left out, as is what it needs.
 * @param store - The catalogue
 * @param index - The index, for the versions the catalogue knows and their titles
 * @param ref - The package
 * @param version - Which version of it
 * @returns The modules, in the order found
 */
export async function requiredModules(
  store: CatalogueStore,
  index: BrowseIndex,
  ref: PackageRef,
  version: string,
): Promise<RequiredModule[]> {
  const found = new Map<string, RequiredModule>();
  const seen = new Set([packageKey(ref)]);
  const queue: { readonly ref: PackageRef; readonly version: string }[] = [{ ref, version }];
  for (let at = 0; at < queue.length && found.size < MOST_REQUIRED; at++) {
    const next = queue[at];
    /* v8 ignore next -- the loop stops at the queue's end */
    if (next === undefined) break;
    const held = await store.releasesOf(next.ref);
    const release = held?.releases.find(kept => kept.version === next.version && kept.detail === 'loaded');
    for (const required of release?.relationships.requires ?? []) {
      const key = packageKey(required.package);
      if (required.package.type !== 'module' || seen.has(key)) continue;
      seen.add(key);
      const pkg = index.byKey.get(key);
      const { minimum, maximum } = required.compatibility;
      const range = relationshipRange(foundryOrder, bounds(minimum ?? null, maximum ?? null), 'foundry');
      const chosen = pkg?.versions.find(candidate => range === undefined || ops.contains(range, candidate.version));
      if (pkg === undefined || chosen === undefined) continue;
      found.set(key, { id: pkg.entry.id, title: pkg.entry.title, version: chosen.version });
      queue.push({ ref: required.package, version: chosen.version });
    }
  }
  return [...found.values()].slice(0, MOST_REQUIRED);
}
