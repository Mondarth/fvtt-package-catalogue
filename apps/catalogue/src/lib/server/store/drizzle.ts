/**
 * The store, in PostgreSQL through Drizzle.
 */
import { createHash } from 'node:crypto';

import { packageKey } from '@mondarth/fvtt-package-catalogue-contract';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  max,
  ne,
  notExists,
  or,
  sql,
} from 'drizzle-orm';
import { union } from 'drizzle-orm/pg-core';

import {
  adminAuditLog,
  packageFavourites,
  packageStars,
  consistencyReports,
  coreReleases,
  crawlRequests,
  listings,
  packages,
  relationships,
  releases,
  hypotheticals,
  projects,
  savedFilters,
  sourceGaps,
  syncRuns,
} from '../db/schema.js';
import { Plan } from '../../projects.js';
import { restorableSince } from '../undo-window.js';

import type {
  Compatibility,
  PackageRef,
  Relationship,
  Release,
  SourceGap,
} from '@mondarth/fvtt-package-catalogue-contract';
import type { SQL } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import type { IndexEntry } from '../refresh.js';
import type { CatalogueStore, ListingType, PackageDetails, PackageReleases, Visibility } from './types.js';

type ReleaseRow = typeof releases.$inferSelect;
type GapRow = typeof sourceGaps.$inferSelect;
type RelationshipRow = typeof relationships.$inferSelect;
type Kind = RelationshipRow['kind'];

const KINDS: readonly Kind[] = ['requires', 'systems', 'conflicts', 'recommends'];

/** A compatibility block from nullable columns, leaving out what is null. */
function compatibilityOf(row: {
  minimum: string | null;
  maximum: string | null;
  verified: string | null;
}): Compatibility {
  return {
    ...(row.minimum !== null && { minimum: row.minimum }),
    ...(row.maximum !== null && { maximum: row.maximum }),
    ...(row.verified !== null && { verified: row.verified }),
  };
}

/** Nullable columns from a compatibility block. */
const columnsOf = ({ minimum, maximum, verified }: Compatibility) => ({
  minimum: minimum ?? null,
  maximum: maximum ?? null,
  verified: verified ?? null,
});

function relationshipOf(row: RelationshipRow): Relationship {
  return {
    package: { type: row.targetType, id: row.targetId },
    compatibility: compatibilityOf(row),
    ...(row.manifest !== null && { manifest: row.manifest }),
    ...(row.reason !== null && { reason: row.reason }),
  };
}

function releaseOf(ref: PackageRef, row: ReleaseRow, related: readonly RelationshipRow[]): Release {
  const of = (kind: Kind) =>
    related
      .filter(relationship => relationship.kind === kind)
      .toSorted((a, b) => a.position - b.position)
      .map(relationshipOf);
  return {
    package: { type: ref.type, id: ref.id },
    version: row.version,
    compatibility: compatibilityOf(row),
    relationships: {
      requires: of('requires'),
      systems: of('systems'),
      conflicts: of('conflicts'),
      recommends: of('recommends'),
    },
    ...(row.manifest !== null && { manifest: row.manifest }),
    ...(row.download !== null && { download: row.download }),
    ...(row.versionManifest !== null && { versionManifest: row.versionManifest }),
    protected: row.protected,
    origin: row.origin,
    detail: row.detail,
    ...(row.listing !== null && { listing: row.listing }),
    ...(row.unlisted && { unlisted: true }),
    ...(row.loadFailed && { loadFailed: true }),
  };
}

/** A gap as a row, for a package or for the package of its own. */
const gapRow = (gap: SourceGap) => ({
  source: gap.source,
  url: gap.url,
  reason: gap.reason,
  status: gap.status ?? null,
  packageKey: gap.package ?? null,
  version: gap.version ?? null,
});

/** The listing's entries of a type, or of both types it offers. */

/**
 * The hosts of public forges: a package's own manifest read from one, as it is read, without credentials, is one anyone
 * may read, so the package is public by default where Foundry VTT's listing does not have it.
 */
const PUBLIC_FORGES = String.raw`^https://(github\.com|raw\.githubusercontent\.com|gitlab\.com)/`;

/** Whether Foundry VTT's listing offers the package now: listed, neither archived nor delisted. */
const offeredNow = sql<boolean>`(${listings.id} is not null and ${listings.delistedAt} is null and coalesce(${listings.status}, '') <> 'archived')`;

/**
 * Who a package is shown to, over Foundry VTT's listing fully joined with the packages the catalogue knows: the
 * visibility an admin, or its owner, set; else public, where the listing offers it; protected, where the listing has
 * it archived or delisted; public, where its own manifest was read from a public forge; and protected otherwise.
 */
const effectiveVisibility = sql<'public' | 'protected' | 'private'>`(case
  when ${packages.visibility} is not null then ${packages.visibility}::text
  when ${offeredNow} then 'public'
  when ${listings.id} is not null then 'protected'
  when ${packages.ownReadAt} is not null and ${packages.ownManifestUrl} ~ ${PUBLIC_FORGES} then 'public'
  else 'protected'
end)`;

/** Where Foundry VTT's listing has the package, over the same join. */
const listingState = sql<'offered' | 'archived' | 'delisted' | 'absent'>`(case
  when ${listings.id} is null then 'absent'
  when ${listings.delistedAt} is not null then 'delisted'
  when coalesce(${listings.status}, '') = 'archived' then 'archived'
  else 'offered'
end)`;

/**
 * A search's text as a pattern matching any text that has it, in any case: its own `%`, `_` and `\` taken as
 * written.
 */
const containing = (text: string): string => `%${text.toLowerCase().replaceAll(/[\\%_]/g, '\\$&')}%`;

/** The package's type, from whichever side of the join has it. */
const joinedType = sql<'module' | 'system' | 'world'>`coalesce(${listings.type}, ${packages.type})`;

/** Of a type, or of both browsed types, from whichever side of the join has it. */
const ofJoinedType = (type: ListingType | undefined) =>
  type === undefined ? sql`${joinedType} in ('module', 'system')` : sql`${joinedType} = ${type}`;

/** How long a package taken to crawl is held from other crawls, unless it is finished or deferred first. */
const CRAWL_HOLD_MS = 60 * 60 * 1000;

/** How many index entries are written in one statement. */
const INDEX_BATCH = 500;

/** An index entry as a row of `listings`, with the hash of what the index gave. */
function listingRow({ ref, lastUpdated, title, premium, details }: IndexEntry) {
  const row = {
    type: ref.type,
    packageId: ref.id,
    title,
    summary: details.summary,
    authorName: details.author?.name ?? null,
    authorUsername: details.author?.username ?? null,
    providerId: details.provider?.id ?? null,
    providerName: details.provider?.name ?? null,
    url: details.url,
    marketplaceUrl: details.marketplaceUrl,
    tags: [...details.tags],
    systems: [...details.systems],
    premium,
    exclusive: details.exclusive,
    status: details.status,
    lastUpdated,
    latestVersion: details.latestVersion,
    versions: [...details.versions],
  };
  return { ...row, hash: createHash('sha256').update(JSON.stringify(row)).digest('hex') };
}

/**
 * How pressing a reason to crawl is, the most pressing least: what was asked for, then what closures need, then
 * refreshes, then warming.
 */
const priorityOf = (reason: SQL | typeof crawlRequests.reason) =>
  sql`case ${reason} when 'request' then 0 when 'closure' then 1 when 'refresh' then 2 else 3 end`;

const CRAWL_PRIORITY = priorityOf(crawlRequests.reason);

function gapOf(row: GapRow): SourceGap {
  return {
    source: row.source,
    url: row.url,
    reason: row.reason,
    ...(row.status !== null && { status: row.status }),
    ...(row.packageKey !== null && { package: row.packageKey }),
    ...(row.version !== null && { version: row.version }),
  };
}

/**
 * The store over a Drizzle database.
 *
 * @param db - The database, migrated
 * @returns The store
 */
export function drizzleStore(db: Database): CatalogueStore {
  /**
   * The ids of a user's projects, but those deleted, as a subquery: what their hypotheticals are theirs by.
   * @param userId - The user
   * @returns The subquery
   */
  const ownedBy = (userId: string) =>
    db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.userId, userId), isNull(projects.deletedAt)));

  async function releasesOfEach(refs: readonly PackageRef[]): Promise<Map<string, PackageReleases>> {
    const found = new Map<string, PackageReleases>();
    if (refs.length === 0) return found;
    const held = await db
      .select({
        id: packages.id,
        type: packages.type,
        packageId: packages.packageId,
        syncedAt: packages.syncedAt,
        unavailable: packages.unavailable,
        unavailableNote: packages.unavailableNote,
      })
      .from(packages)
      .where(or(...refs.map(ref => and(eq(packages.type, ref.type), eq(packages.packageId, ref.id)))));
    const ids = held.map(row => row.id);
    const rows =
      ids.length === 0
        ? []
        : await db.select().from(releases).where(inArray(releases.packageRef, ids)).orderBy(asc(releases.id));
    const related =
      rows.length === 0
        ? []
        : await db
            .select()
            .from(relationships)
            .where(
              inArray(
                relationships.releaseRef,
                rows.map(row => row.id),
              ),
            );
    const byKey = new Map(held.map(row => [packageKey({ type: row.type, id: row.packageId }), row]));
    const rowsOf = Map.groupBy(rows, row => row.packageRef);
    const relatedTo = Map.groupBy(related, relationship => relationship.releaseRef);
    for (const ref of refs) {
      const key = packageKey(ref);
      const pkg = byKey.get(key);
      if (pkg === undefined || found.has(key)) continue;
      found.set(key, {
        releases: (rowsOf.get(pkg.id) ?? []).map(row => releaseOf(ref, row, relatedTo.get(row.id) ?? [])),
        asOf: pkg.syncedAt,
        unavailable:
          pkg.unavailable === null
            ? null
            : { reason: pkg.unavailable, ...(pkg.unavailableNote !== null && { note: pkg.unavailableNote }) },
      });
    }
    return found;
  }

  return {
    async ping() {
      await db.execute(sql`select 1`);
    },

    async status() {
      const [held] = await db.select({ packages: count(), asOf: max(packages.syncedAt) }).from(packages);
      const [released] = await db.select({ releases: count() }).from(releases);
      /* v8 ignore next -- an aggregate without GROUP BY always gives one row */
      if (held === undefined || released === undefined) throw new Error('The status could not be counted');
      const [latest] = await db
        .select()
        .from(consistencyReports)
        .orderBy(desc(consistencyReports.at), desc(consistencyReports.id))
        .limit(1);
      return {
        packages: held.packages,
        releases: released.releases,
        asOf: held.asOf,
        consistency: latest === undefined ? null : { at: latest.at.toISOString(), ...latest.report },
      };
    },

    async releasesOf(ref) {
      return (await releasesOfEach([ref])).get(packageKey(ref));
    },

    releasesOfEach,

    async saveReleases(ref, given, { source, at, remove = [] }) {
      const stranger = given.find(release => release.package.type !== ref.type || release.package.id !== ref.id);
      if (stranger !== undefined)
        throw new Error(`A release of ${stranger.package.type}:${stranger.package.id} is not of ${ref.type}:${ref.id}`);

      await db.transaction(async tx => {
        const [saved] = await tx
          .insert(packages)
          .values({ type: ref.type, packageId: ref.id, syncedAt: at })
          // Releases found make the package available, if it was not.
          .onConflictDoUpdate({
            target: [packages.type, packages.packageId],
            set: { syncedAt: at, unavailable: null, unavailableNote: null },
          })
          .returning({ id: packages.id });
        /* v8 ignore next -- an upsert always returns its row */
        if (saved === undefined) throw new Error(`${ref.type}:${ref.id} was not saved`);

        // Their relationships go with them.
        if (remove.length > 0)
          await tx
            .delete(releases)
            .where(and(eq(releases.packageRef, saved.id), inArray(releases.version, [...remove])));

        for (const release of given) {
          const values = {
            packageRef: saved.id,
            version: release.version,
            ...columnsOf(release.compatibility),
            listing: release.listing ?? null,
            manifest: release.manifest ?? null,
            download: release.download ?? null,
            versionManifest: release.versionManifest ?? null,
            protected: release.protected,
            origin: release.origin,
            detail: release.detail,
            unlisted: release.unlisted ?? false,
            loadFailed: release.loadFailed ?? false,
            source,
            updatedAt: sql`now()`,
          };
          const [row] = await tx
            .insert(releases)
            .values(values)
            .onConflictDoUpdate({ target: [releases.packageRef, releases.version], set: values })
            .returning({ id: releases.id });
          /* v8 ignore next -- an upsert always returns its row */
          if (row === undefined) throw new Error(`${ref.type}:${ref.id} ${release.version} was not saved`);

          await tx.delete(relationships).where(eq(relationships.releaseRef, row.id));
          const related = KINDS.flatMap(kind =>
            release.relationships[kind].map((relationship, position) => ({
              releaseRef: row.id,
              kind,
              position,
              targetType: relationship.package.type,
              targetId: relationship.package.id,
              ...columnsOf(relationship.compatibility),
              manifest: relationship.manifest ?? null,
              reason: relationship.reason ?? null,
            })),
          );
          if (related.length > 0) await tx.insert(relationships).values(related);
        }
      });
    },

    async saveUnavailable(ref, { reason, note }, { at }) {
      await db.transaction(async tx => {
        const marked = { syncedAt: at, unavailable: reason, unavailableNote: note ?? null };
        const [saved] = await tx
          .insert(packages)
          .values({ type: ref.type, packageId: ref.id, ...marked })
          .onConflictDoUpdate({ target: [packages.type, packages.packageId], set: marked })
          .returning({ id: packages.id });
        /* v8 ignore next -- an upsert always returns its row */
        if (saved === undefined) throw new Error(`${ref.type}:${ref.id} was not saved`);
        // Their relationships go with them.
        await tx.delete(releases).where(eq(releases.packageRef, saved.id));
      });
    },

    async coreReleases() {
      return db
        .select({ version: coreReleases.version, generation: coreReleases.generation, channel: coreReleases.channel })
        .from(coreReleases)
        .orderBy(asc(coreReleases.generation), asc(sql`split_part(${coreReleases.version}, '.', 2)::integer`));
    },

    async saveCoreReleases(core) {
      if (core.length === 0) return;
      await db
        .insert(coreReleases)
        .values([...core])
        .onConflictDoUpdate({
          target: coreReleases.version,
          set: { generation: sql`excluded.generation`, channel: sql`excluded.channel` },
        });
    },

    async gapsOf(keys) {
      if (keys.length === 0) return [];
      const rows = await db
        .select()
        .from(sourceGaps)
        .where(inArray(sourceGaps.packageKey, [...keys]))
        .orderBy(asc(sourceGaps.id));
      return rows.map(gapOf);
    },

    async recordGaps(gaps) {
      if (gaps.length === 0) return;
      await db.insert(sourceGaps).values(gaps.map(gapRow));
    },

    async requestCrawl(requests) {
      if (requests.length === 0) return;
      await db
        .insert(crawlRequests)
        .values(
          requests.map(({ package: ref, reason, manifest }) => ({
            type: ref.type,
            packageId: ref.id,
            reason,
            manifest: manifest ?? null,
          })),
        )
        .onConflictDoUpdate({
          target: [crawlRequests.type, crawlRequests.packageId],
          // A package keeps the most pressing reason it was queued for: once asked for, it stays asked for, and one
          // queued to warm that a closure needs is needed.
          set: {
            reason: sql`case when ${priorityOf(sql`excluded.reason`)} < ${CRAWL_PRIORITY} then excluded.reason else ${crawlRequests.reason} end`,
            // A manifest URL given is kept until the package is crawled.
            manifest: sql`coalesce(excluded.manifest, ${crawlRequests.manifest})`,
          },
        });
    },

    async nextCrawl(now, { warm = true } = {}) {
      return db.transaction(async tx => {
        // Locked, and one locked already passed over, so that two workers never take one package.
        const [row] = await tx
          .select()
          .from(crawlRequests)
          .where(and(lte(crawlRequests.notBefore, now), warm ? undefined : ne(crawlRequests.reason, 'warm')))
          .orderBy(CRAWL_PRIORITY, asc(crawlRequests.id))
          .limit(1)
          .for('update', { skipLocked: true });
        if (row === undefined) return undefined;
        await tx
          .update(crawlRequests)
          .set({ notBefore: new Date(now.getTime() + CRAWL_HOLD_MS) })
          .where(eq(crawlRequests.id, row.id));
        return {
          id: row.id,
          package: { type: row.type, id: row.packageId },
          reason: row.reason,
          attempts: row.attempts,
          ...(row.manifest !== null && { manifest: row.manifest }),
        };
      });
    },

    async finishCrawl(id) {
      await db.delete(crawlRequests).where(eq(crawlRequests.id, id));
    },

    async deferCrawl(id, until) {
      await db
        .update(crawlRequests)
        .set({ attempts: sql`${crawlRequests.attempts} + 1`, notBefore: until })
        .where(eq(crawlRequests.id, id));
    },

    async replaceGaps(key, gaps) {
      await db.transaction(async tx => {
        await tx.delete(sourceGaps).where(eq(sourceGaps.packageKey, key));
        if (gaps.length > 0) await tx.insert(sourceGaps).values(gaps.map(gap => ({ ...gapRow(gap), packageKey: key })));
      });
    },

    async declaredManifests(ref) {
      const rows = await db
        // Not null: the query leaves out relationships that declare no manifest.
        .selectDistinct({ manifest: sql<string>`${relationships.manifest}` })
        .from(relationships)
        .where(
          and(
            eq(relationships.targetType, ref.type),
            eq(relationships.targetId, ref.id),
            isNotNull(relationships.manifest),
          ),
        )
        .orderBy(asc(relationships.manifest));
      return rows.map(row => row.manifest);
    },

    async detailsOf(refs) {
      const found = new Map<string, PackageDetails>();
      if (refs.length === 0) return found;
      const rows = await db
        .select({
          type: packages.type,
          packageId: packages.packageId,
          heldTitle: packages.title,
          ownTitle: packages.ownTitle,
          heldPremium: packages.premium,
          syncedAt: packages.syncedAt,
          ownVersion: packages.ownVersion,
          ownReadAt: packages.ownReadAt,
          ownCheckedAt: packages.ownCheckedAt,
          listedTitle: listings.title,
          latest: listings.latestVersion,
          listedPremium: listings.premium,
        })
        .from(packages)
        .leftJoin(listings, and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId)))
        .where(or(...refs.map(ref => and(eq(packages.type, ref.type), eq(packages.packageId, ref.id)))));
      for (const row of rows) {
        found.set(packageKey({ type: row.type, id: row.packageId }), {
          // As Foundry VTT's index lists it, or listed it, or else as the package's own manifest gives it.
          title: row.listedTitle ?? row.heldTitle ?? row.ownTitle,
          latest: row.latest,
          premium: row.listedPremium ?? row.heldPremium,
          syncedAt: row.syncedAt,
          ownVersion: row.ownVersion,
          ownReadAt: row.ownReadAt,
          ownCheckedAt: row.ownCheckedAt,
        });
      }
      return found;
    },

    async listing(type) {
      const rows = await db
        .select({
          type: joinedType,
          packageId: sql<string>`coalesce(${listings.packageId}, ${packages.packageId})`,
          listed: offeredNow,
          listing: listings,
          ownTitle: packages.ownTitle,
          ownSummary: packages.ownSummary,
          ownAuthor: packages.ownAuthor,
          ownUrl: packages.ownUrl,
          ownVersion: packages.ownVersion,
        })
        .from(listings)
        .fullJoin(packages, and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId)))
        .where(and(ofJoinedType(type), sql`${effectiveVisibility} = 'public'`))
        // As first listed; then those Foundry VTT's listing does not offer, as first known.
        .orderBy(sql`${listings.id} asc nulls last`, asc(packages.id));
      return rows.map(row => {
        const ref = { type: row.type, id: row.packageId };
        const { listing } = row;
        // What the listing gives, where it offers it; else what the package's own manifest gives.
        return row.listed && listing !== null
          ? {
              ref,
              title: listing.title,
              summary: listing.summary,
              author: listing.authorName,
              url: listing.url,
              tags: listing.tags,
              systems: listing.systems,
              premium: listing.premium,
              exclusive: listing.exclusive,
              latest: listing.latestVersion,
              versions: listing.versions,
              listed: true,
            }
          : {
              ref,
              title: row.ownTitle ?? listing?.title ?? null,
              summary: row.ownSummary ?? listing?.summary ?? null,
              author: row.ownAuthor ?? listing?.authorName ?? null,
              url: row.ownUrl ?? listing?.url ?? null,
              tags: [],
              systems: [],
              premium: false,
              exclusive: false,
              latest: row.ownVersion,
              versions: [],
              listed: false,
            };
      });
    },

    async savedFilters(userId) {
      return db
        .select({ id: savedFilters.id, name: savedFilters.name, query: savedFilters.query })
        .from(savedFilters)
        .where(and(eq(savedFilters.userId, userId), isNull(savedFilters.deletedAt)))
        .orderBy(asc(savedFilters.id));
    },

    async saveFilter(userId, { name, query }) {
      const [saved] = await db
        .insert(savedFilters)
        .values({ userId, name, query })
        .returning({ id: savedFilters.id, name: savedFilters.name, query: savedFilters.query });
      /* v8 ignore next -- an insert of one row returns one */
      if (saved === undefined) throw new Error('The filter was not saved');
      return saved;
    },

    async renameFilter(userId, id, name) {
      const renamed = await db
        .update(savedFilters)
        .set({ name })
        .where(and(eq(savedFilters.id, id), eq(savedFilters.userId, userId), isNull(savedFilters.deletedAt)))
        .returning({ id: savedFilters.id });
      return renamed.length > 0;
    },

    async deleteFilter(userId, id, at) {
      // Those deleted more than a day ago can be undone no more.
      await db
        .delete(savedFilters)
        .where(and(eq(savedFilters.userId, userId), lt(savedFilters.deletedAt, restorableSince(at))));
      const deleted = await db
        .update(savedFilters)
        .set({ deletedAt: at })
        .where(and(eq(savedFilters.id, id), eq(savedFilters.userId, userId), isNull(savedFilters.deletedAt)))
        .returning({ id: savedFilters.id });
      return deleted.length > 0;
    },

    async deletedFilters(userId, since) {
      const rows = await db
        .select({
          id: savedFilters.id,
          name: savedFilters.name,
          query: savedFilters.query,
          deletedAt: savedFilters.deletedAt,
        })
        .from(savedFilters)
        .where(and(eq(savedFilters.userId, userId), gte(savedFilters.deletedAt, since)))
        .orderBy(desc(savedFilters.deletedAt), desc(savedFilters.id));
      return rows.map(({ deletedAt, ...filter }) => ({
        ...filter,
        /* v8 ignore next -- every row the query gives was deleted, since the time given */
        deletedAt: (deletedAt ?? since).toISOString(),
      }));
    },

    async restoreFilter(userId, id, since) {
      const restored = await db
        .update(savedFilters)
        .set({ deletedAt: null })
        .where(and(eq(savedFilters.id, id), eq(savedFilters.userId, userId), gte(savedFilters.deletedAt, since)))
        .returning({ id: savedFilters.id });
      return restored.length > 0;
    },

    async projects(userId) {
      const owned = await db
        .select({ id: projects.id, name: projects.name, base: projects.base })
        .from(projects)
        .where(and(eq(projects.userId, userId), isNull(projects.deletedAt)))
        .orderBy(asc(projects.id));
      if (owned.length === 0) return [];
      const kept = await db
        .select({
          id: hypotheticals.id,
          projectRef: hypotheticals.projectRef,
          name: hypotheticals.name,
          setup: hypotheticals.setup,
          plan: hypotheticals.plan,
        })
        .from(hypotheticals)
        .where(
          and(
            inArray(
              hypotheticals.projectRef,
              owned.map(project => project.id),
            ),
            isNull(hypotheticals.deletedAt),
          ),
        )
        .orderBy(asc(hypotheticals.id));
      const of = Map.groupBy(kept, hypothetical => hypothetical.projectRef);
      return owned.map(project => ({
        ...project,
        hypotheticals: (of.get(project.id) ?? []).map(({ id, name, setup, plan }) => ({
          id,
          name,
          setup,
          // A plan of a shape no longer read is as none: it is made again.
          plan: plan === null ? null : (Plan.safeParse(plan).data ?? null),
        })),
      }));
    },

    async createProject(userId, { name, base }) {
      const [made] = await db
        .insert(projects)
        .values({ userId, name, base })
        .returning({ id: projects.id, name: projects.name, base: projects.base });
      /* v8 ignore next -- an insert of one row returns one */
      if (made === undefined) throw new Error('The project was not made');
      return { ...made, hypotheticals: [] };
    },

    async updateProject(userId, id, change) {
      const changed = await db
        .update(projects)
        .set(change)
        .where(and(eq(projects.id, id), eq(projects.userId, userId), isNull(projects.deletedAt)))
        .returning({ id: projects.id });
      return changed.length > 0;
    },

    async deleteProject(userId, id, at) {
      // Those deleted more than a day ago can be undone no more: projects, with their hypotheticals, and hypotheticals.
      const since = restorableSince(at);
      await db.delete(projects).where(and(eq(projects.userId, userId), lt(projects.deletedAt, since)));
      await db
        .delete(hypotheticals)
        .where(and(inArray(hypotheticals.projectRef, ownedBy(userId)), lt(hypotheticals.deletedAt, since)));
      const deleted = await db
        .update(projects)
        .set({ deletedAt: at })
        .where(and(eq(projects.id, id), eq(projects.userId, userId), isNull(projects.deletedAt)))
        .returning({ id: projects.id });
      return deleted.length > 0;
    },

    async restoreProject(userId, id, since) {
      const restored = await db
        .update(projects)
        .set({ deletedAt: null })
        .where(and(eq(projects.id, id), eq(projects.userId, userId), gte(projects.deletedAt, since)))
        .returning({ id: projects.id });
      return restored.length > 0;
    },

    async deletedProjects(userId, since) {
      const rows = await db
        .select({ id: projects.id, name: projects.name, deletedAt: projects.deletedAt })
        .from(projects)
        .where(and(eq(projects.userId, userId), gte(projects.deletedAt, since)))
        .orderBy(desc(projects.deletedAt), desc(projects.id));
      return rows.map(({ deletedAt, ...project }) => ({
        ...project,
        /* v8 ignore next -- every row the query gives was deleted, since the time given */
        deletedAt: (deletedAt ?? since).toISOString(),
      }));
    },

    async createHypothetical(userId, projectId, { name, setup }) {
      const [project] = await db
        .select({ id: projects.id })
        .from(projects)
        .where(and(eq(projects.id, projectId), eq(projects.userId, userId), isNull(projects.deletedAt)));
      if (project === undefined) return undefined;
      const [made] = await db
        .insert(hypotheticals)
        .values({ projectRef: project.id, name, setup })
        .returning({ id: hypotheticals.id, name: hypotheticals.name, setup: hypotheticals.setup });
      /* v8 ignore next -- an insert of one row returns one */
      if (made === undefined) throw new Error('The hypothetical was not made');
      return { ...made, plan: null };
    },

    async updateHypothetical(userId, id, change) {
      const changed = await db
        .update(hypotheticals)
        .set(change)
        .where(
          and(
            eq(hypotheticals.id, id),
            inArray(hypotheticals.projectRef, ownedBy(userId)),
            isNull(hypotheticals.deletedAt),
          ),
        )
        .returning({ id: hypotheticals.id });
      return changed.length > 0;
    },

    async deleteHypothetical(userId, id, at) {
      const deleted = await db
        .update(hypotheticals)
        .set({ deletedAt: at })
        .where(
          and(
            eq(hypotheticals.id, id),
            inArray(hypotheticals.projectRef, ownedBy(userId)),
            isNull(hypotheticals.deletedAt),
          ),
        )
        .returning({ id: hypotheticals.id });
      return deleted.length > 0;
    },

    async restoreHypothetical(userId, id, since) {
      const restored = await db
        .update(hypotheticals)
        .set({ deletedAt: null })
        .where(
          and(
            eq(hypotheticals.id, id),
            inArray(hypotheticals.projectRef, ownedBy(userId)),
            gte(hypotheticals.deletedAt, since),
          ),
        )
        .returning({ id: hypotheticals.id });
      return restored.length > 0;
    },

    async deletedHypotheticals(userId, since) {
      const rows = await db
        .select({
          id: hypotheticals.id,
          name: hypotheticals.name,
          deletedAt: hypotheticals.deletedAt,
          projectId: hypotheticals.projectRef,
        })
        .from(hypotheticals)
        .where(and(inArray(hypotheticals.projectRef, ownedBy(userId)), gte(hypotheticals.deletedAt, since)))
        .orderBy(desc(hypotheticals.deletedAt), desc(hypotheticals.id));
      return rows.map(({ deletedAt, ...hypothetical }) => ({
        ...hypothetical,
        /* v8 ignore next -- every row the query gives was deleted, since the time given */
        deletedAt: (deletedAt ?? since).toISOString(),
      }));
    },

    async browseReleases() {
      const rows = await db
        .select({
          id: releases.id,
          type: packages.type,
          packageId: packages.packageId,
          version: releases.version,
          minimum: releases.minimum,
          verified: releases.verified,
          maximum: releases.maximum,
          detail: releases.detail,
          unlisted: releases.unlisted,
        })
        .from(releases)
        .innerJoin(packages, eq(packages.id, releases.packageRef))
        .where(isNull(packages.unavailable))
        .orderBy(asc(releases.id));
      const systems = await db
        .select({
          releaseRef: relationships.releaseRef,
          id: relationships.targetId,
          minimum: relationships.minimum,
          maximum: relationships.maximum,
        })
        .from(relationships)
        .where(eq(relationships.kind, 'systems'))
        .orderBy(asc(relationships.releaseRef), asc(relationships.position));
      const systemsOf = Map.groupBy(systems, system => system.releaseRef);
      return rows.map(row => ({
        package: { type: row.type, id: row.packageId },
        version: row.version,
        minimum: row.minimum,
        verified: row.verified,
        maximum: row.maximum,
        loaded: row.detail === 'loaded',
        unlisted: row.unlisted,
        systems: (systemsOf.get(row.id) ?? []).map(({ id, minimum, maximum }) => ({ id, minimum, maximum })),
      }));
    },

    async listingStamp(type) {
      // What changes whenever an answer made from the listing would: an entry of Foundry VTT's listing, what a package's
      // own manifest gives of it, or a visibility set, of any package of the type, and how many are public.
      const [row] = await db
        .select({
          changedAt:
            sql<Date | null>`greatest(max(${listings.updatedAt}), max(${packages.ownChangedAt}), max(${packages.visibilitySetAt}))`.mapWith(
              // Drizzle maps no null: none is changed.
              value => new Date(value as string),
            ),
          count: sql<number>`count(*) filter (where ${effectiveVisibility} = 'public')`.mapWith(Number),
        })
        .from(listings)
        .fullJoin(packages, and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId)))
        .where(ofJoinedType(type));
      /* v8 ignore next -- an aggregate without GROUP BY always gives one row */
      if (row === undefined) throw new Error('The listing could not be counted');
      // The stars: given, the latest is later; taken back, there are fewer.
      const [starred] = await db
        .select({
          total: count(),
          latest: max(packageStars.starredAt),
        })
        .from(packageStars)
        .where(type === undefined ? inArray(packageStars.type, ['module', 'system']) : eq(packageStars.type, type));
      return {
        count: row.count,
        changedAt: row.changedAt,
        /* v8 ignore next -- an aggregate without GROUP BY always gives one row */
        stars: { total: starred?.total ?? 0, latest: starred?.latest ?? null },
      };
    },

    async adminPackages({ search, visibility, set, limit, offset }) {
      const id = sql<string>`coalesce(${listings.packageId}, ${packages.packageId})`;
      const title = sql<string | null>`coalesce(${listings.title}, ${packages.ownTitle}, ${packages.title})`;
      const term = search.trim();
      const where = and(
        ofJoinedType(undefined),
        term === ''
          ? undefined
          : sql`(lower(${id}) like ${containing(term)} or lower(${title}) like ${containing(term)})`,
        visibility === undefined ? undefined : sql`${effectiveVisibility} = ${visibility}`,
        set === undefined ? undefined : set ? isNotNull(packages.visibility) : isNull(packages.visibility),
      );
      const join = and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId));
      const [rows, [counted]] = await Promise.all([
        db
          .select({
            type: joinedType,
            packageId: id,
            title,
            listing: listingState,
            ownManifestUrl: packages.ownManifestUrl,
            visibility: packages.visibility,
            effective: effectiveVisibility,
          })
          .from(listings)
          .fullJoin(packages, join)
          .where(where)
          .orderBy(id, joinedType)
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(listings).fullJoin(packages, join).where(where),
      ]);
      return {
        packages: rows.map(row => ({
          ref: { type: row.type, id: row.packageId },
          title: row.title,
          listing: row.listing,
          ownManifestUrl: row.ownManifestUrl,
          visibility: row.visibility,
          effective: row.effective,
        })),
        /* v8 ignore next -- a count without GROUP BY always gives one row */
        total: counted?.total ?? 0,
      };
    },

    async setVisibility(ref, visibility, by) {
      // A world is not a package the catalogue lists.
      if (ref.type === 'world') return undefined;
      const { type } = ref;
      return db.transaction(async tx => {
        const where = and(eq(packages.type, type), eq(packages.packageId, ref.id));
        const locked = () => tx.select({ visibility: packages.visibility }).from(packages).where(where).for('update');
        let [row] = await locked();
        if (row === undefined) {
          // One Foundry VTT's listing has, that the catalogue never crawled, has no row of its own yet.
          const [listed] = await tx
            .select({ id: listings.id })
            .from(listings)
            .where(and(eq(listings.type, type), eq(listings.packageId, ref.id)));
          if (listed === undefined) return undefined;
          await tx.insert(packages).values({ type, packageId: ref.id }).onConflictDoNothing();
          [row] = await locked();
          /* v8 ignore next -- just inserted, in this transaction, or by another before it */
          if (row === undefined) return undefined;
        }
        const before: Visibility | null = row.visibility;
        await tx.update(packages).set({ visibility, visibilitySetAt: new Date() }).where(where);
        const note = by.note?.trim() ?? '';
        await tx.insert(adminAuditLog).values({
          actorId: by.actorId,
          action: 'package.set-visibility',
          subject: packageKey(ref),
          before: { visibility: before },
          after: { visibility },
          note: note === '' ? null : note,
          requestId: by.requestId,
        });
        return { before, after: visibility };
      });
    },

    async adminAudit({ subject, limit }) {
      return db
        .select()
        .from(adminAuditLog)
        .where(subject === undefined ? undefined : eq(adminAuditLog.subject, subject))
        .orderBy(desc(adminAuditLog.id))
        .limit(limit);
    },

    async titlesOf(refs) {
      if (refs.length === 0) return new Map();
      const id = sql<string>`coalesce(${listings.packageId}, ${packages.packageId})`;
      const rows = await db
        .select({
          type: joinedType,
          packageId: id,
          title: sql<string | null>`coalesce(${listings.title}, ${packages.ownTitle}, ${packages.title})`,
        })
        .from(listings)
        .fullJoin(packages, and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId)))
        .where(or(...refs.map(ref => sql`(${joinedType} = ${ref.type} and ${id} = ${ref.id})`)));
      return new Map(
        rows.flatMap(row =>
          row.title === null ? [] : [[packageKey({ type: row.type, id: row.packageId }), row.title] as const],
        ),
      );
    },

    async starCounts() {
      const rows = await db
        .select({ type: packageStars.type, packageId: packageStars.packageId, stars: count() })
        .from(packageStars)
        .groupBy(packageStars.type, packageStars.packageId);
      return new Map(rows.map(row => [packageKey({ type: row.type, id: row.packageId }), row.stars]));
    },

    async starredOf(userId, refs) {
      if (refs.length === 0) return new Set();
      const rows = await db
        .select({ type: packageStars.type, packageId: packageStars.packageId })
        .from(packageStars)
        .where(
          and(
            eq(packageStars.userId, userId),
            or(...refs.map(ref => and(eq(packageStars.type, ref.type), eq(packageStars.packageId, ref.id)))),
          ),
        );
      return new Set(rows.map(row => packageKey({ type: row.type, id: row.packageId })));
    },

    async setStar(userId, ref, starred) {
      const of = and(eq(packageStars.type, ref.type), eq(packageStars.packageId, ref.id));
      if (starred)
        await db.insert(packageStars).values({ userId, type: ref.type, packageId: ref.id }).onConflictDoNothing();
      else await db.delete(packageStars).where(and(eq(packageStars.userId, userId), of));
      const [counted] = await db.select({ stars: count() }).from(packageStars).where(of);
      /* v8 ignore next -- a count without GROUP BY always gives one row */
      return counted?.stars ?? 0;
    },

    async deleteUserData(userId) {
      return db.transaction(async tx => {
        // Each project's hypotheticals go with it (`onDelete: 'cascade'`).
        const filters = await tx
          .delete(savedFilters)
          .where(eq(savedFilters.userId, userId))
          .returning({ id: savedFilters.id });
        const gone = await tx.delete(projects).where(eq(projects.userId, userId)).returning({ id: projects.id });
        const stars = await tx
          .delete(packageStars)
          .where(eq(packageStars.userId, userId))
          .returning({ type: packageStars.type });
        const favourites = await tx
          .delete(packageFavourites)
          .where(eq(packageFavourites.userId, userId))
          .returning({ type: packageFavourites.type });
        return {
          savedFilters: filters.length,
          projects: gone.length,
          stars: stars.length,
          favourites: favourites.length,
        };
      });
    },

    async userIdsWithData() {
      const rows = await union(
        db.select({ userId: savedFilters.userId }).from(savedFilters),
        db.select({ userId: projects.userId }).from(projects),
        db.select({ userId: packageStars.userId }).from(packageStars),
        db.select({ userId: packageFavourites.userId }).from(packageFavourites),
      );
      return rows.map(row => row.userId).sort();
    },

    async favouritesOf(userId) {
      const rows = await db
        .select({ type: packageFavourites.type, packageId: packageFavourites.packageId })
        .from(packageFavourites)
        .where(eq(packageFavourites.userId, userId))
        .orderBy(asc(packageFavourites.favouritedAt), asc(packageFavourites.type), asc(packageFavourites.packageId));
      return rows.map(row => ({ type: row.type, id: row.packageId }));
    },

    async setFavourite(userId, ref, favourite) {
      if (favourite)
        await db.insert(packageFavourites).values({ userId, type: ref.type, packageId: ref.id }).onConflictDoNothing();
      else
        await db
          .delete(packageFavourites)
          .where(
            and(
              eq(packageFavourites.userId, userId),
              eq(packageFavourites.type, ref.type),
              eq(packageFavourites.packageId, ref.id),
            ),
          );
    },

    async privateOf(refs) {
      if (refs.length === 0) return new Set();
      const rows = await db
        .select({ type: packages.type, packageId: packages.packageId })
        .from(packages)
        .leftJoin(listings, and(eq(listings.type, packages.type), eq(listings.packageId, packages.packageId)))
        .where(
          and(
            or(...refs.map(ref => and(eq(packages.type, ref.type), eq(packages.packageId, ref.id)))),
            sql`${effectiveVisibility} = 'private'`,
          ),
        );
      return new Set(rows.map(row => packageKey({ type: row.type, id: row.packageId })));
    },

    async unknownOf(refs) {
      if (refs.length === 0) return [];
      const held = await db
        .select({ type: packages.type, packageId: packages.packageId })
        .from(packages)
        .where(or(...refs.map(ref => and(eq(packages.type, ref.type), eq(packages.packageId, ref.id)))));
      const known = new Set(held.map(row => packageKey({ type: row.type, id: row.packageId })));
      return refs.filter(ref => !known.has(packageKey(ref)));
    },

    async startRun(job, at) {
      const [row] = await db.insert(syncRuns).values({ job, startedAt: at }).returning({ id: syncRuns.id });
      /* v8 ignore next -- an insert always returns its row */
      if (row === undefined) throw new Error(`The run of ${job} was not recorded`);
      return row.id;
    },

    async finishRun(id, { at, outcome, requests, error }) {
      await db
        .update(syncRuns)
        .set({ finishedAt: at, outcome, requests, error: error ?? null })
        .where(eq(syncRuns.id, id));
    },

    async lastSuccess(job) {
      const [row] = await db
        .select({ finishedAt: syncRuns.finishedAt })
        .from(syncRuns)
        .where(and(eq(syncRuns.job, job), eq(syncRuns.outcome, 'ok')))
        .orderBy(desc(syncRuns.finishedAt))
        .limit(1);
      return row?.finishedAt ?? null;
    },

    async heldPackages() {
      const rows = await db
        .select({
          type: packages.type,
          packageId: packages.packageId,
          syncedAt: packages.syncedAt,
          listingUpdatedAt: packages.listingUpdatedAt,
          title: packages.title,
          premium: packages.premium,
          unavailable: packages.unavailable,
        })
        .from(packages)
        .orderBy(asc(packages.id));
      return rows.map(({ type, packageId, ...rest }) => ({ ref: { type, id: packageId }, ...rest }));
    },

    async ownChecksDue(before, limit) {
      const rows = await db
        .select({ type: packages.type, packageId: packages.packageId })
        .from(packages)
        .where(and(isNull(packages.unavailable), or(isNull(packages.ownCheckedAt), lt(packages.ownCheckedAt, before))))
        .orderBy(sql`${packages.ownCheckedAt} asc nulls first`, asc(packages.id))
        .limit(limit);
      return rows.map(({ type, packageId }) => ({ type, id: packageId }));
    },

    async saveOwnChecks(checks, at) {
      if (checks.length === 0) return;
      await db.transaction(async tx => {
        for (const check of checks) {
          const where = and(eq(packages.type, check.ref.type), eq(packages.packageId, check.ref.id));
          if (check.outcome !== 'read') {
            // One that failed keeps what was last read; one with no manifest of its own keeps no version.
            const none = check.outcome === 'none' && { ownVersion: null, ownReadAt: null };
            await tx
              .update(packages)
              .set({ ownCheckedAt: at, ...none })
              .where(where);
            continue;
          }
          const own = {
            ownVersion: check.version,
            ownManifestUrl: check.manifestUrl ?? null,
            ownSummary: check.summary ?? null,
            ownAuthor: check.author ?? null,
            ownUrl: check.url ?? null,
            ...(check.title !== undefined && { ownTitle: check.title }),
          };
          const [before] = await tx
            .select({
              ownVersion: packages.ownVersion,
              ownManifestUrl: packages.ownManifestUrl,
              ownSummary: packages.ownSummary,
              ownAuthor: packages.ownAuthor,
              ownUrl: packages.ownUrl,
              ownTitle: packages.ownTitle,
              ownReadAt: packages.ownReadAt,
            })
            .from(packages)
            .where(where);
          // When what it gives of the package changes, or it is first read, the listing's answer may change with it.
          const changed =
            before !== undefined &&
            (before.ownReadAt === null ||
              Object.entries(own).some(([key, value]) => before[key as keyof typeof own] !== value));
          await tx
            .update(packages)
            .set({ ownCheckedAt: at, ownReadAt: at, ...own, ...(changed && { ownChangedAt: at }) })
            .where(where);
        }
      });
    },

    async consistencyInputs() {
      const indexed = await db
        .select({
          type: listings.type,
          packageId: listings.packageId,
          status: listings.status,
          latestVersion: listings.latestVersion,
          versions: listings.versions,
        })
        .from(listings)
        .where(and(isNull(listings.delistedAt), ne(listings.type, 'world')))
        .orderBy(asc(listings.id));
      const held = await db
        .select({
          id: packages.id,
          type: packages.type,
          packageId: packages.packageId,
          unavailable: packages.unavailable,
          ownVersion: packages.ownVersion,
        })
        .from(packages)
        .orderBy(asc(packages.id));
      const versions = await db
        .select({ packageRef: releases.packageRef, version: releases.version, listing: releases.listing })
        .from(releases)
        .orderBy(asc(releases.id));
      const releasesOf = Map.groupBy(versions, row => row.packageRef);
      return {
        indexed: indexed.map(row => ({
          ref: { type: row.type, id: row.packageId },
          archived: row.status === 'archived',
          latestVersion: row.latestVersion,
          versions: row.versions,
        })),
        held: held.map(row => ({
          ref: { type: row.type, id: row.packageId },
          unavailable: row.unavailable,
          ownVersion: row.ownVersion,
          releases: (releasesOf.get(row.id) ?? []).map(({ version, listing }) => ({
            version,
            ...(listing !== null && { listing }),
          })),
        })),
      };
    },

    async saveConsistency({ at, ...report }) {
      await db.insert(consistencyReports).values({ at: new Date(at), report });
    },

    async unwarmed() {
      const rows = await db
        .select({ type: listings.type, packageId: listings.packageId })
        .from(listings)
        .where(
          and(
            isNull(listings.delistedAt),
            or(isNull(listings.status), ne(listings.status, 'archived')),
            ne(listings.type, 'world'),
            notExists(
              db
                .select({ id: packages.id })
                .from(packages)
                .where(and(eq(packages.type, listings.type), eq(packages.packageId, listings.packageId))),
            ),
            notExists(
              db
                .select({ id: crawlRequests.id })
                .from(crawlRequests)
                .where(and(eq(crawlRequests.type, listings.type), eq(crawlRequests.packageId, listings.packageId))),
            ),
          ),
        )
        .orderBy(sql`${listings.lastUpdated} desc nulls last`, asc(listings.id));
      return rows.map(({ type, packageId }) => ({ type, id: packageId }));
    },

    async saveListings(given) {
      if (given.length === 0) return;
      await db.transaction(async tx => {
        for (const { ref, listingUpdatedAt, title, premium } of given) {
          await tx
            .update(packages)
            .set({ listingUpdatedAt, title, premium })
            .where(and(eq(packages.type, ref.type), eq(packages.packageId, ref.id)));
        }
      });
    },

    async saveIndex(entries, at) {
      const kept = await db
        .select({
          id: listings.id,
          type: listings.type,
          packageId: listings.packageId,
          hash: listings.hash,
          delistedAt: listings.delistedAt,
        })
        .from(listings);
      const byKey = new Map(kept.map(row => [packageKey({ type: row.type, id: row.packageId }), row]));
      const rows = new Map(entries.map(entry => [packageKey(entry.ref), listingRow(entry)]));
      const added = [...rows].filter(([key]) => !byKey.has(key)).map(([, row]) => ({ ...row, updatedAt: at }));
      const changed = [...rows].flatMap(([key, row]) => {
        const held = byKey.get(key);
        return held !== undefined && (held.hash !== row.hash || held.delistedAt !== null) ? [{ id: held.id, row }] : [];
      });
      const listed = kept.filter(row => row.delistedAt === null);
      const gone =
        rows.size * 2 < listed.length
          ? []
          : listed.filter(row => !rows.has(packageKey({ type: row.type, id: row.packageId }))).map(row => row.id);
      await db.transaction(async tx => {
        for (let start = 0; start < added.length; start += INDEX_BATCH) {
          await tx.insert(listings).values(added.slice(start, start + INDEX_BATCH));
        }
        for (const { id, row } of changed) {
          await tx
            .update(listings)
            .set({ ...row, delistedAt: null, updatedAt: at })
            .where(eq(listings.id, id));
        }
        for (let start = 0; start < gone.length; start += INDEX_BATCH) {
          await tx
            .update(listings)
            .set({ delistedAt: at, updatedAt: at })
            .where(and(inArray(listings.id, gone.slice(start, start + INDEX_BATCH)), isNull(listings.delistedAt)));
        }
      });
      return { added: added.length, changed: changed.length, delisted: gone.length };
    },
  };
}
