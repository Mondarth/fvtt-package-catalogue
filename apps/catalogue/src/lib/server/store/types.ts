/**
 * The store: everything the API and the worker read and write. Routes and services see only this interface, never
 * Drizzle, so that the database can change behind it and tests can stand in for it.
 */
import type { DeletedUserData } from '@mondarth/catalogue-internal-contract';
import type {
  ConsistencyReport,
  CoreRelease,
  PackageRef,
  Release,
  SourceGap,
  UnavailableReason,
} from '@mondarth/fvtt-package-catalogue-contract';
import type { CheckedPackage, IndexedPackage } from '../consistency.js';
import type { HeldPackage, IndexEntry, ListedVersion, Listing, OwnCheck } from '../refresh.js';
import type { DeletedFilter, SavedFilter } from '../../browse.js';
import type { Hypothetical, Plan, Project, ProjectSetup } from '../../projects.js';

/** Something a user deleted, which can be restored for a while: its id, its name, and when, as an ISO time. */
export interface Deleted {
  readonly id: number;
  readonly name: string;
  readonly deletedAt: string;
}

/** A hypothetical deleted, which can be restored: with the project it is of. */
export interface DeletedHypothetical extends Deleted {
  readonly projectId: number;
}

/** What the catalogue holds, for the status endpoint. */
export interface CatalogueStatus {
  readonly packages: number;
  readonly releases: number;
  /** When a package's releases were last brought up to date; null if none ever were. */
  readonly asOf: Date | null;
  /** How it last compared with Foundry VTT's index; null if it never has. */
  readonly consistency: ConsistencyReport | null;
}

/** A package's releases, as known when they were last brought up to date. */
export interface PackageReleases {
  readonly releases: readonly Release[];
  readonly asOf: Date | null;
  /** Why the package cannot be had, if it cannot: then it has no releases. */
  readonly unavailable: Unavailable | null;
}

/** Why a package cannot be had. */
export interface Unavailable {
  readonly reason: UnavailableReason;
  /** More of why, in words. */
  readonly note?: string;
}

/** The catalogue's data. */
export interface CatalogueStore {
  /** Resolves once the database answers. */
  ping(): Promise<void>;
  status(): Promise<CatalogueStatus>;
  /** A package's releases, oldest first as stored; undefined if the catalogue does not know the package. */
  releasesOf(ref: PackageRef): Promise<PackageReleases | undefined>;
  /**
   * The releases of each package the catalogue knows, by package key (`<type>:<id>`), in the order asked. A package it
   * does not know is left out.
   */
  releasesOfEach(refs: readonly PackageRef[]): Promise<ReadonlyMap<string, PackageReleases>>;
  /**
   * Records releases of a package, adding the package if it is new. A release of a version already held replaces it,
   * relationships and all; releases not given are kept, but for the versions `options.remove` names, which go.
   *
   * @throws {Error} If a release is of another package
   */
  saveReleases(ref: PackageRef, releases: readonly Release[], options: SaveOptions): Promise<void>;
  /**
   * Records that a package cannot be had, adding the package if it is new, and removing every release held of it. Saving
   * its releases again makes it available.
   */
  saveUnavailable(ref: PackageRef, unavailable: Unavailable, options: SaveOptions): Promise<void>;
  /** Foundry VTT's builds, oldest first. */
  coreReleases(): Promise<CoreRelease[]>;
  /** Records builds of Foundry VTT; a build already held is replaced. */
  saveCoreReleases(core: readonly CoreRelease[]): Promise<void>;
  /** What sources could not fetch or read for these packages, by package key, oldest first. */
  gapsOf(keys: readonly string[]): Promise<SourceGap[]>;
  recordGaps(gaps: readonly SourceGap[]): Promise<void>;
  /**
   * Queues packages for the worker to fetch. A package already queued stays queued once, for the most pressing reason
   * it was ever queued for, in the order of {@link nextCrawl}.
   */
  requestCrawl(requests: readonly CrawlRequest[]): Promise<void>;
  /**
   * Takes the next package the worker may crawl at this time: asked for before needed, needed before due a refresh, due
   * a refresh before warming, oldest first within each. Undefined if none is due. It is held for an hour, so that no
   * other crawl takes it, until it is finished or deferred; one neither, as when the worker stops mid-crawl, is given
   * again once the hour is over.
   *
   * @param options.warm - Whether a package queued to warm may be given; true by default
   */
  nextCrawl(now: Date, options?: { readonly warm?: boolean }): Promise<QueuedCrawl | undefined>;
  /** Takes a crawled package off the queue. */
  finishCrawl(id: number): Promise<void>;
  /** Leaves a package on the queue after a failed crawl, counting the failure, not to be tried before `until`. */
  deferCrawl(id: number, until: Date): Promise<void>;
  /** Replaces what sources could not fetch or read for a package, by its key, with the gaps of its latest crawl. */
  replaceGaps(key: string, gaps: readonly SourceGap[]): Promise<void>;
  /** The manifest URLs that held releases' relationships give for a package, which a crawl may find it by. */
  declaredManifests(ref: PackageRef): Promise<string[]>;
  /**
   * What a lookup gives of each package held, by package key, beside its releases: its listing's title, newest version
   * and premium flag, when it was synced, and what its own manifest last gave. A package not held is left out.
   */
  detailsOf(refs: readonly PackageRef[]): Promise<ReadonlyMap<string, PackageDetails>>;
  /**
   * The public packages of a type, or of both: those the catalogue's copy of Foundry VTT's listing offers, neither
   * archived nor delisted, in the order first listed, and those public by other means (`listed: false`), as first known.
   * A package's visibility, as set, comes before either.
   */
  listing(type?: ListingType): Promise<ListedEntry[]>;
  /**
   * The titles of these packages, by key, as Foundry VTT's listing gives them, else their own manifests: those that
   * have one, whatever their visibility, as given, markup and all.
   */
  titlesOf(refs: readonly PackageRef[]): Promise<ReadonlyMap<string, string>>;
  /** How many stars each package was given, by key: those with any. */
  starCounts(): Promise<ReadonlyMap<string, number>>;
  /** Which of these packages a user starred, by key. */
  starredOf(userId: string, refs: readonly PackageRef[]): Promise<ReadonlySet<string>>;
  /**
   * Gives a package a user's star, or takes it back: one each, at most, so giving it again, or taking back none, changes
   * nothing.
   *
   * @returns How many stars the package has now
   */
  setStar(userId: string, ref: PackageRef, starred: boolean): Promise<number>;
  /**
   * Deletes everything the catalogue keeps of a user, as their account is deleted: their saved filters, projects and
   * hypotheticals, deleted ones too, stars and favourites, in one transaction.
   *
   * @returns How much of each was deleted: none, of a user it has nothing of
   */
  deleteUserData(userId: string): Promise<DeletedUserData>;
  /** Every user the catalogue keeps anything of, once each, in order: their saved filters, projects, stars or favourites. */
  userIdsWithData(): Promise<string[]>;
  /** The packages a user made favourites of, in the order made. */
  favouritesOf(userId: string): Promise<PackageRef[]>;
  /**
   * Makes a package one of a user's favourites, or takes it back: one each, at most, so making it again, or taking back
   * none, changes nothing.
   */
  setFavourite(userId: string, ref: PackageRef, favourite: boolean): Promise<void>;
  /** Which of these packages are private, by key: to be answered as packages the catalogue does not know. */
  privateOf(refs: readonly PackageRef[]): Promise<ReadonlySet<string>>;
  /**
   * Every module and game system the catalogue knows, whatever its visibility, for its admins: those Foundry VTT's
   * listing has, offered, archived or delisted, and those it does not, by ID, a page at a time.
   */
  adminPackages(query: AdminPackageQuery): Promise<{ packages: AdminPackage[]; total: number }>;
  /**
   * Sets who a package is shown to, or, given null, clears what was set, so that its default applies; and records it
   * in the admin audit log, in the same transaction.
   *
   * @returns What was set before and after, or undefined if the catalogue knows no such module or game system
   */
  setVisibility(
    ref: PackageRef,
    visibility: Visibility | null,
    by: AdminAction,
  ): Promise<{ before: Visibility | null; after: Visibility | null } | undefined>;
  /** What admins have done, newest first: to one subject, such as `module:emma`, or to any. */
  adminAudit(query: { readonly subject?: string; readonly limit: number }): Promise<AdminAuditRow[]>;
  /**
   * What changes whenever the listing's answer may: how many public packages of the type there are, and when an entry of
   * Foundry VTT's listing, what a package's own manifest gives of it, or a visibility set, last changed; and the stars of
   * the type's packages, how many in all and when the latest was given, which a star given or taken back changes. A
   * response made from the listing is the same while this is.
   */
  listingStamp(type?: ListingType): Promise<{
    readonly count: number;
    readonly changedAt: Date | null;
    readonly stars: { readonly total: number; readonly latest: Date | null };
  }>;
  /**
   * Every release held of every package available, as the catalogue is browsed by: its version, the Foundry VTT
   * versions it declares, and the game systems it declares with theirs. Its other relationships are not given: they are
   * a release's details, asked for one at a time (`releasesOf`).
   */
  browseReleases(): Promise<BrowseRelease[]>;
  /** A user's saved filters, but those deleted, in the order saved. */
  savedFilters(userId: string): Promise<SavedFilter[]>;
  /** Saves a filter for a user. */
  saveFilter(userId: string, filter: { readonly name: string; readonly query: string }): Promise<SavedFilter>;
  /** Renames a user's saved filter; false if they have no such filter. */
  renameFilter(userId: string, id: number, name: string): Promise<boolean>;
  /**
   * Deletes a user's saved filter, marked, so that it can be restored, and forgets those deleted more than a day
   * before; false if they have no such filter.
   */
  deleteFilter(userId: string, id: number, at: Date): Promise<boolean>;
  /** A user's saved filters they deleted since a time, the latest deleted first. */
  deletedFilters(userId: string, since: Date): Promise<DeletedFilter[]>;
  /** Restores a user's saved filter they deleted since a time; false if they have no such filter deleted since. */
  restoreFilter(userId: string, id: number, since: Date): Promise<boolean>;
  /** A user's projects, but those deleted, each with its hypotheticals but those deleted, in the order made. */
  projects(userId: string): Promise<Project[]>;
  /** Makes a project for a user. */
  createProject(userId: string, project: { readonly name: string; readonly base: ProjectSetup }): Promise<Project>;
  /** Changes a user's project's name or base; false if they have no such project. */
  updateProject(
    userId: string,
    id: number,
    change: { readonly name?: string; readonly base?: ProjectSetup },
  ): Promise<boolean>;
  /**
   * Deletes a user's project, marked, so that it can be restored, and forgets their projects and hypotheticals deleted
   * more than a day before; false if they have no such project.
   */
  deleteProject(userId: string, id: number, at: Date): Promise<boolean>;
  /** Restores a user's project they deleted since a time; false if they have no such project deleted since. */
  restoreProject(userId: string, id: number, since: Date): Promise<boolean>;
  /** A user's projects they deleted since a time, the latest deleted first. */
  deletedProjects(userId: string, since: Date): Promise<Deleted[]>;
  /** Makes a hypothetical of a user's project; undefined if they have no such project. */
  createHypothetical(
    userId: string,
    projectId: number,
    hypothetical: { readonly name: string; readonly setup: ProjectSetup },
  ): Promise<Hypothetical | undefined>;
  /** Changes a hypothetical of a user's project, its name or setup; false if they have no such hypothetical. */
  updateHypothetical(
    userId: string,
    id: number,
    change: { readonly name?: string; readonly setup?: ProjectSetup; readonly plan?: Plan | null },
  ): Promise<boolean>;
  /** Deletes a hypothetical of a user's project, marked, so that it can be restored; false if there is no such one. */
  deleteHypothetical(userId: string, id: number, at: Date): Promise<boolean>;
  /** Restores a hypothetical of a user's project, deleted since a time; false if there is no such one. */
  restoreHypothetical(userId: string, id: number, since: Date): Promise<boolean>;
  /** The hypotheticals of a user's projects, those still there, deleted since a time, the latest deleted first. */
  deletedHypotheticals(userId: string, since: Date): Promise<DeletedHypothetical[]>;
  /** Which of these packages the catalogue does not know, in the order given. */
  unknownOf(refs: readonly PackageRef[]): Promise<PackageRef[]>;
  /** Records that a run of a worker job started, and returns its id. */
  startRun(job: string, at: Date): Promise<number>;
  /** Records how a run of a worker job ended. */
  finishRun(id: number, end: RunEnd): Promise<void>;
  /** When a run of a job last ended well; null if none ever did. */
  lastSuccess(job: string): Promise<Date | null>;
  /** Every package the catalogue holds, with when it was synced and its listing details. */
  heldPackages(): Promise<HeldPackage[]>;
  /**
   * The packages held, and available, whose own manifest was last checked before `before`, or never, the least recently
   * checked first, never checked first of all; at most `limit`.
   */
  ownChecksDue(before: Date, limit: number): Promise<PackageRef[]>;
  /**
   * Records checks of packages' own manifests, made at `at`: a package read keeps the version its manifest gave; one
   * with no manifest of its own keeps none; one whose manifest could not be read keeps what it last gave.
   */
  saveOwnChecks(checks: readonly OwnCheck[], at: Date): Promise<void>;
  /**
   * What the consistency check compares: the catalogue's copy of Foundry VTT's index, delisted entries and worlds left
   * out, and every package held, with its releases' versions and listings.
   */
  consistencyInputs(): Promise<{ indexed: IndexedPackage[]; held: CheckedPackage[] }>;
  /** Keeps a consistency check's report; the latest is the status's. */
  saveConsistency(report: ConsistencyReport): Promise<void>;
  /**
   * The packages Foundry VTT's index lists, and has not archived, that the catalogue does not hold and has not queued,
   * the most recently changed first: those to warm.
   */
  unwarmed(): Promise<PackageRef[]>;
  /** Saves Foundry VTT's index's details of packages held; a package not held is left out. */
  saveListings(listings: readonly Listing[]): Promise<void>;
  /**
   * Keeps the catalogue's copy of Foundry VTT's index, held or not: an entry new or changed is written, one the index
   * lists again is no longer delisted, and one it no longer lists is marked delisted at `at`. An index that lists fewer
   * than half the entries kept delists none, as it is more likely cut short than so many packages gone.
   */
  saveIndex(entries: readonly IndexEntry[], at: Date): Promise<IndexSaved>;
}

/** What saving Foundry VTT's index changed. */
export interface IndexSaved {
  readonly added: number;
  /** Entries that changed, among them those listed again. */
  readonly changed: number;
  readonly delisted: number;
}

/** The types of package Foundry VTT's listing offers to install. */
export type ListingType = 'module' | 'system';

/** A release held, as the catalogue is browsed by it. */
export interface BrowseRelease {
  readonly package: PackageRef;
  readonly version: string;
  readonly minimum: string | null;
  readonly verified: string | null;
  readonly maximum: string | null;
  /** Whether it was read from its manifest (`loaded`), not only listed: only then are its game systems known. */
  readonly loaded: boolean;
  /** Whether it is not on Foundry's package listing, its author having published it elsewhere ahead of the listing. */
  readonly unlisted: boolean;
  /** The game systems it declares, with the versions of each it declares; none, and it works with any. */
  readonly systems: readonly {
    readonly id: string;
    readonly minimum: string | null;
    readonly maximum: string | null;
  }[];
}

/** Who a package is shown to: see `docs/api.md`, "Who sees a package". */
export type Visibility = 'public' | 'protected' | 'private';

/** Where Foundry VTT's listing has a package: offering it, archived, delisted, or not at all. */
export type ListingState = 'offered' | 'archived' | 'delisted' | 'absent';

/** A package, as its admins find it. */
export interface AdminPackage {
  readonly ref: PackageRef;
  /** Its title: the listing's, else its own manifest's, if either gives one. */
  readonly title: string | null;
  readonly listing: ListingState;
  /** Where its own manifest was last read from, if it was. */
  readonly ownManifestUrl: string | null;
  /** The visibility set, or null for its default. */
  readonly visibility: Visibility | null;
  /** Who it is shown to: what was set, else its default. */
  readonly effective: Visibility;
}

/** Which packages admins look for. */
export interface AdminPackageQuery {
  /** Part of an ID or title, in any case; empty for any. */
  readonly search: string;
  /** Only those shown to these, in effect. */
  readonly visibility?: Visibility | undefined;
  /** Only those whose visibility was set (true), or that have their default (false). */
  readonly set?: boolean | undefined;
  readonly limit: number;
  readonly offset: number;
}

/** Who did something admins may do, why, and in which request, for the admin audit log. */
export interface AdminAction {
  /** The admin's user id. */
  readonly actorId: string;
  /** Why, in their words, if they gave a reason: trimmed, and none if blank. */
  readonly note: string | null;
  readonly requestId: string | null;
}

/** An entry in the admin audit log. */
export interface AdminAuditRow {
  readonly id: number;
  readonly at: Date;
  readonly actorId: string;
  readonly action: string;
  readonly subject: string | null;
  readonly before: unknown;
  readonly after: unknown;
  readonly note: string | null;
  readonly requestId: string | null;
}

/** A package the catalogue's copy of Foundry VTT's listing offers. */
export interface ListedEntry {
  readonly ref: PackageRef;
  readonly title: string | null;
  readonly summary: string | null;
  readonly author: string | null;
  readonly url: string | null;
  readonly tags: readonly string[];
  readonly systems: readonly string[];
  readonly premium: boolean;
  readonly exclusive: boolean;
  readonly latest: string | null;
  readonly versions: readonly ListedVersion[];
  /**
   * Whether Foundry VTT's listing offers it: false for a package public by other means, its details from its own
   * manifest, as one whose author publishes it on a public forge ahead of the listing.
   */
  readonly listed: boolean;
}

/** What a lookup gives of a package held, beside its releases. */
export interface PackageDetails {
  /** As Foundry VTT's index lists it, or as last saved from it, or else as its own manifest gave it; null if none. */
  readonly title: string | null;
  readonly latest: string | null;
  readonly premium: boolean;
  readonly syncedAt: Date | null;
  readonly ownVersion: string | null;
  readonly ownReadAt: Date | null;
  readonly ownCheckedAt: Date | null;
}

/** A package on the worker's queue. */
export interface QueuedCrawl extends CrawlRequest {
  readonly id: number;
  /** How many crawls of it have failed. */
  readonly attempts: number;
}

/** How a run of a worker job ended. */
export interface RunEnd {
  readonly at: Date;
  readonly outcome: 'ok' | 'failed';
  /** How many HTTP requests it made. */
  readonly requests: number;
  readonly error?: string;
}

/** A package for the worker to fetch, and why. */
export interface CrawlRequest {
  readonly package: PackageRef;
  /**
   * `request`: a client asked for it. `closure`: a package asked for needs it. `refresh`: it is due an update. `warm`:
   * the index lists it and no client has needed it yet, so that it is held before one does.
   */
  readonly reason: 'request' | 'closure' | 'refresh' | 'warm';
  /**
   * A manifest URL a client gave for it, which a crawl declares: a package installed by its manifest alone, on no
   * listing, is found by nothing else. Kept once given, until the package is crawled.
   */
  readonly manifest?: string;
}

/** Where saved releases came from, and when. */
export interface SaveOptions {
  /** What saved the releases: the worker's `crawl`, or a test's seed. */
  readonly source: string;
  /** When they were fetched: the package's new `asOf`. */
  readonly at: Date;
  /** Versions held to remove, relationships and all, as a crawl finds them gone (see `crawlPackage`). */
  readonly remove?: readonly string[];
}
