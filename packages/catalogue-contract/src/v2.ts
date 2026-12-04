/**
 * Version 2 of the HTTP API: answers shaped for clients that ask the catalogue alone, such as EMMA, as few times as
 * they can. Version 1 is retired.
 */
import { z } from 'zod';

import { AsOf, ConsistencyReport, Count, MAX_UNIVERSE_PACKAGES, UnavailablePackage } from './api.js';
import { CoreRelease } from './core.js';
import { PackageRef } from './package.js';
import { Release, Version } from './release.js';

/** The version of the API these schemas describe; part of every path. */
export const API_V2_VERSION = 'v2';

/** The path every endpoint of version 2 is under. */
export const API_V2_BASE = `/api/${API_V2_VERSION}`;

/** The path of a lookup: a set of packages, everything they need, and how fresh each is. */
export const LOOKUP_PATH = `${API_V2_BASE}/lookup`;

/** The path of Foundry VTT's listing, as the catalogue keeps it: every package it offers to install. */
export const LISTING_PATH = `${API_V2_BASE}/listing`;

/** The path of Foundry VTT's builds. */
export const CORE_PATH = `${API_V2_BASE}/core`;

/** The path that reads a manifest URL a user gives, to install a package from. */
export const MANIFEST_PATH = `${API_V2_BASE}/manifest`;

/** The path that has packages' own manifests checked again now, as a client's "check live" asks. */
export const RECHECK_PATH = `${API_V2_BASE}/recheck`;

/** The path of what the catalogue holds. */
export const STATUS_PATH = `${API_V2_BASE}/status`;

/** The path of the signed-in user a token is for, and their subscription: for a user's token alone. */
export const ME_PATH = `${API_V2_BASE}/me`;

/** The most packages one recheck may ask for: those a user means to see fresh, not every package installed. */
export const MAX_RECHECK_PACKAGES = 50;

/**
 * How long after a package's own manifest was last checked it may be checked again, in seconds: one checked since is
 * given as it was, however many clients ask.
 */
export const RECHECK_MIN_SECONDS = 300;

/** A time, as ISO 8601, or null for never. */
const Time = z.iso.datetime().nullable();

/** A package to look up, with what the client knows of it. */
export const LookupPackageRequest = PackageRef.extend({
  /** The version installed, which is given whatever `fromGeneration` leaves out. */
  installed: Version.exactOptional(),
  /**
   * The manifest URL it was installed from: a package the catalogue does not hold is found by it, as one installed
   * from a manifest alone is found by nothing else.
   */
  manifest: z.url().exactOptional(),
});
export type LookupPackageRequest = z.infer<typeof LookupPackageRequest>;

/** `POST /api/v2/lookup`: the packages to start from, such as those installed. */
export const LookupRequest = z.object({
  packages: z.array(LookupPackageRequest).min(1).max(MAX_UNIVERSE_PACKAGES),
  /**
   * Only releases that may run on a build of this generation of Foundry VTT or a later one, by the `maximum` they
   * declare, and the versions installed: what a client on that generation can choose from. Every release when left out.
   */
  fromGeneration: z.int().positive().exactOptional(),
});
export type LookupRequest = z.infer<typeof LookupRequest>;

/** A release of a package given with its package: the package is not given again. */
export const PackageRelease = Release.omit({ package: true });
export type PackageRelease = z.infer<typeof PackageRelease>;

/**
 * What the catalogue last found in a package's own manifest, as Foundry VTT's updater reads it: the version it gave,
 * when it was last read, and when it was last tried. A client that wants it fresher asks for it to be checked again.
 */
export const OwnManifest = z.object({
  version: Version.nullable(),
  readAt: Time,
  checkedAt: Time,
});
export type OwnManifest = z.infer<typeof OwnManifest>;

/** A package looked up, or needed by one, with its releases and how fresh they are. */
export const LookupPackage = z.object({
  package: PackageRef,
  /** Its title, as Foundry VTT's listing gives it; null if it is not listed. */
  title: z.string().nullable(),
  /** The newest version, where Foundry VTT's listing gives it, which it does for few packages. */
  latest: Version.nullable(),
  /** Premium content: installing it needs the user's licence. */
  premium: z.boolean(),
  /** When its releases were last brought up to date. */
  syncedAt: Time,
  own: OwnManifest,
  releases: z.array(PackageRelease),
});
export type LookupPackage = z.infer<typeof LookupPackage>;

/** A package the catalogue does not hold yet, queued for it to fetch, and when to ask again. */
export const PendingPackage = z.object({
  package: PackageRef,
  /** Seconds after which asking again may find it. */
  retryAfter: z.int().positive(),
});
export type PendingPackage = z.infer<typeof PendingPackage>;

/**
 * `POST /api/v2/lookup`: the packages asked for and every package their releases require or run in, each once, with its
 * releases, as far as the catalogue holds them; with Foundry VTT's builds.
 */
export const LookupResponse = z.object({
  core: z.array(CoreRelease),
  packages: z.array(LookupPackage),
  /** Packages asked for or needed that the catalogue does not hold yet. */
  pending: z.array(PendingPackage),
  /** Packages asked for or needed that cannot be had, with no releases, and not followed further. */
  unavailable: z.array(UnavailablePackage),
  /**
   * Packages held whose sources could not all be listed when they were last brought up to date, so may have newer
   * versions the catalogue does not hold.
   */
  unreached: z.array(PackageRef),
  /** The oldest time any of the packages held was brought up to date. */
  asOf: Time,
});
export type LookupResponse = z.infer<typeof LookupResponse>;

/** A version as Foundry VTT's listing lists it, the newest of a line of builds, with the builds it runs on. */
export const ListedVersion = z.object({
  version: Version,
  minimum: Version.nullable(),
  maximum: Version.nullable(),
  verified: Version.nullable(),
  /** Its manifest's URL, as the listing gives it, which Foundry VTT installs it from. */
  manifest: z.string().nullable(),
  /** Where its release notes are, as the listing gives it. */
  notes: z.string().nullable(),
});
export type ListedVersion = z.infer<typeof ListedVersion>;

/** A package Foundry VTT's listing offers to install, as its Setup screen shows it. */
export const ListedPackage = z.object({
  package: PackageRef,
  title: z.string(),
  summary: z.string().nullable(),
  author: z.string().nullable(),
  /** Its project's web page, as the listing gives it. */
  url: z.string().nullable(),
  tags: z.array(z.string()),
  /** The IDs of the game systems it is for; empty for any. */
  systems: z.array(z.string()),
  /** Premium content: installing it needs the user's licence. */
  premium: z.boolean(),
  exclusive: z.boolean(),
  /** The newest version, where the listing gives it, which it does for few packages. */
  latest: Version.nullable(),
  /** A version for each line of builds, as the listing lists them. */
  versions: z.array(ListedVersion),
  /**
   * Whether Foundry VTT's listing offers it: false for a package public by other means, as one whose author publishes
   * it on a public forge ahead of the listing, its details then from its own manifest. True where a catalogue before
   * this field gives none.
   */
  listed: z.boolean().default(true),
  /** How many users starred it on the catalogue's website; 0 where a catalogue before this field gives none. */
  stars: z.number().int().nonnegative().default(0),
});
export type ListedPackage = z.infer<typeof ListedPackage>;

/**
 * `GET /api/v2/listing`, or `?type=module` or `?type=system` for one type: every public package, those Foundry VTT's
 * listing offers, neither archived nor delisted, and those public by other means (`listed: false`), unless their
 * visibility, as set, keeps them out. The same for every client, so it is given with an `ETag`, and answered `304`
 * while it has not changed.
 */
export const ListingResponse = z.object({
  packages: z.array(ListedPackage),
  /** When the catalogue's copy of the listing last changed. */
  asOf: Time,
});
export type ListingResponse = z.infer<typeof ListingResponse>;

/** `GET /api/v2/core`: Foundry VTT's builds, oldest first, given with an `ETag` as the listing is. */
export const CoreResponse = z.object({
  core: z.array(CoreRelease),
});
export type CoreResponse = z.infer<typeof CoreResponse>;

/** `POST /api/v2/recheck`: the packages whose own manifests to check again now. */
export const RecheckRequest = z.object({
  packages: z.array(PackageRef).min(1).max(MAX_RECHECK_PACKAGES),
});
export type RecheckRequest = z.infer<typeof RecheckRequest>;

/** A package rechecked: what its own manifest gives now, and whether that is a version the catalogue does not hold. */
export const RecheckedPackage = z.object({
  package: PackageRef,
  own: OwnManifest,
  /** Whether it gave a version not held: the package is queued, and given as pending. */
  changed: z.boolean(),
});
export type RecheckedPackage = z.infer<typeof RecheckedPackage>;

/**
 * `POST /api/v2/recheck`: each package asked for that the catalogue holds, once, with what its own manifest gives now;
 * one checked in the last {@link RECHECK_MIN_SECONDS} is given as it was then. A package not held is left out: look it
 * up, and it is queued.
 */
export const RecheckResponse = z.object({
  packages: z.array(RecheckedPackage),
  /** The packages that gave a version not held, queued to be crawled: look them up again after `retryAfter`. */
  pending: z.array(PendingPackage),
});
export type RecheckResponse = z.infer<typeof RecheckResponse>;

/** `POST /api/v2/manifest`: a manifest URL a user gives, and the type of package they mean to install from it. */
export const ManifestRequest = z.object({
  url: z.url({ protocol: /^https?$/ }),
  type: z.enum(['module', 'system']),
});
export type ManifestRequest = z.infer<typeof ManifestRequest>;

/**
 * `POST /api/v2/manifest`: the package the manifest describes, with its title, as a release whose manifest is the URL
 * given, for its version alone, since what it gives is what the user chose; or why it is none. The catalogue queues
 * the package, found by the URL, so that a lookup soon holds its other releases.
 *
 * - `unreadable`: it could not be had. `reason` is as a gap gives it, or `refused`, a URL that may not be fetched,
 *   such as one of a private address, or that redirects too often; or `too-large`.
 * - `other-type`: it is a manifest of the other type of package, which Foundry VTT would install as the type asked.
 * - `not-manifest`: what it gave is not a manifest.
 */
export const ManifestResponse = z.union([
  z.object({ ok: z.literal(true), title: z.string(), release: Release }),
  z.object({
    ok: z.literal(false),
    problem: z.literal('unreadable'),
    reason: z.enum(['http', 'network', 'invalid', 'refused', 'too-large']),
    status: z.int().exactOptional(),
    host: z.string(),
  }),
  z.object({ ok: z.literal(false), problem: z.literal('other-type'), type: z.enum(['module', 'system']) }),
  z.object({ ok: z.literal(false), problem: z.literal('not-manifest') }),
]);
export type ManifestResponse = z.infer<typeof ManifestResponse>;

/** `GET /api/v2/status`: what the catalogue holds. */
export const StatusResponse = z.object({
  apiVersion: z.literal(API_V2_VERSION),
  /** The catalogue's own release. */
  version: z.string(),
  packages: Count,
  releases: Count,
  asOf: AsOf,
  /** How it last compared with Foundry VTT's index; null if it never has. */
  consistency: ConsistencyReport.nullable(),
});
export type StatusResponse = z.infer<typeof StatusResponse>;

/** A user's role. */
export const Role = z.enum(['user', 'admin']);
export type Role = z.infer<typeof Role>;

/**
 * `GET /api/v2/me`: who a user's token is for, and whether they may use the API, for a client to say so, such as to
 * ask them to renew. It answers whether or not they are subscribed.
 */
export const MeResponse = z.object({
  user: z.object({
    /** Their user id, three words and two digits, as the website shows it. */
    handle: z.string(),
    /** The name they chose to be shown by, if any. */
    nickname: z.string().nullable(),
    role: Role,
  }),
  subscription: z.object({
    /** When the time it was given or bought ends or ended, as an ISO 8601 time; null if there never was any. */
    paidUntil: z.iso.datetime().nullable(),
    /** Whether they are subscribed now: by that time, or by Patreon. */
    active: z.boolean(),
    /** Whether Patreon subscribes them now: a patron of the catalogue's campaign at the least pledge, or more. */
    patreon: z.boolean(),
  }),
  /** Whether the token reaches every endpoint: subscribed, or an admin. */
  entitled: z.boolean(),
});
export type MeResponse = z.infer<typeof MeResponse>;
