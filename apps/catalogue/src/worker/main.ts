/**
 * The worker: the catalogue's process for work outside requests.
 *
 *   node build/worker/main.js migrate   applies the database migrations, then exits
 *   node build/worker/main.js run       crawls the queue, refreshes what changed and keeps Foundry VTT's builds up to
 *                                       date, until stopped
 *   node build/worker/main.js drain     does what is due now, then exits
 *   node build/worker/main.js recrawl   queues every package held to be crawled again, then exits
 *   node build/worker/main.js forget-deleted-users [--apply]
 *                                       says whose catalogue data is of users the accounts say there are not, and,
 *                                       with --apply, deletes it, then exits: run once, where the server is, as it
 *                                       asks the accounts (ACCOUNTS_URL, ACCOUNTS_KEY)
 */
import {
  foundryCoreReleases,
  foundryIndexSource,
  githubSource,
  gitlabSource,
  httpClient,
  manifestUrlSource,
} from '@mondarth/fvtt-resolver/sources';

import { httpAccounts } from '@mondarth/accounts-contract/client';

import { readConfig } from '#lib/server/config.js';
import { connect } from '#lib/server/db/connect.js';
import { hostLimited } from '#lib/server/host-limit.js';
import { createLogger } from '#lib/server/log.js';
import { lruCache, versionsOnly } from '#lib/server/lru-cache.js';
import { readOverrides } from '#lib/server/overrides.js';
import { fetchIndex } from '#lib/server/refresh.js';
import { forgetDeletedUsers } from '#lib/server/forget-deleted.js';
import { drizzleStore } from '#lib/server/store/drizzle.js';

import { createWorker } from './worker.js';

import type { Cache } from '@mondarth/fvtt-resolver/sources';
import type { PackageOverrides } from '#lib/server/overrides.js';

const COMMANDS = ['migrate', 'run', 'drain', 'recrawl', 'forget-deleted-users'];

const config = readConfig(process.env);
const log = createLogger({ level: config.LOG_LEVEL }).child({ process: 'worker' });
const [command] = process.argv.slice(2);

/** How many packages' own manifest versions the worker keeps, at a few hundred bytes each. */
const OWN_VERSIONS = 20_000;

/** The worker, over the database and the web, with the package overrides. */
function workerOver(connection: ReturnType<typeof connect>, overrides: PackageOverrides) {
  // One cache for the process: Foundry VTT's index is fetched once in five minutes, not once a crawl.
  const cache = lruCache(config.CACHE_ENTRIES);
  // The versions of packages' own manifests, apart, so that each is revalidated by its ETag an hour on: enough for
  // every package the index lists, and more.
  const versions = versionsOnly(lruCache(OWN_VERSIONS));
  // One limit for the process: every crawl in hand asks the same hosts.
  const send = hostLimited(globalThis.fetch, config.CRAWL_PER_HOST);
  /** A client for one job, through a cache, with a budget of its own. */
  const clientWith = (through: Cache) => () =>
    httpClient({
      fetch: send,
      cache: through,
      budget: { maxRequests: config.CRAWL_MAX_REQUESTS },
      userAgent: `fvtt-package-catalogue/${__CATALOGUE_VERSION__} (+https://mondarth.github.io/fvtt-package-catalogue/)`,
    });
  return createWorker({
    store: drizzleStore(connection.db),
    log,
    http: clientWith(cache),
    ownHttp: clientWith(versions),
    sources: http => [
      foundryIndexSource(http, { indexUrl: config.FOUNDRY_INDEX_URL }),
      githubSource(http, { ...(config.GITHUB_TOKEN !== undefined && { token: config.GITHUB_TOKEN }) }),
      gitlabSource(http, { ...(config.GITLAB_TOKEN !== undefined && { token: config.GITLAB_TOKEN }) }),
      manifestUrlSource(http),
    ],
    coreReleases: http => foundryCoreReleases(http, { url: config.FOUNDRY_RELEASES_URL }),
    index: http => fetchIndex(http, config.FOUNDRY_INDEX_URL),
    overrides,
    pollMs: config.CRAWL_POLL_SECONDS * 1000,
    refreshEveryMs: config.REFRESH_MINUTES * 60 * 1000,
    staleMs: config.REFRESH_STALE_DAYS * 24 * 60 * 60 * 1000,
    warmPerHour: config.WARM_PER_HOUR,
    crawlConcurrency: config.CRAWL_CONCURRENCY,
    ownCheckStaleMs: config.OWN_MANIFEST_CHECK_MINUTES * 60 * 1000,
  });
}

async function main(): Promise<number> {
  if (command === undefined || !COMMANDS.includes(command)) {
    log.error('Unknown command', { command, commands: COMMANDS });
    return 2;
  }
  const connection = connect(config.DATABASE_URL);
  try {
    switch (command) {
      case 'migrate':
        await connection.migrate(config.MIGRATIONS_DIR);
        log.info('The database is up to date', { migrations: config.MIGRATIONS_DIR });
        return 0;
      case 'drain': {
        const { crawled } = await workerOver(connection, await readOverrides(config.PACKAGE_OVERRIDES_FILE)).drain();
        log.info('The queue is drained', { crawled });
        return 0;
      }
      case 'recrawl':
        await workerOver(connection, await readOverrides(config.PACKAGE_OVERRIDES_FILE)).recrawl();
        return 0;
      case 'forget-deleted-users': {
        if (config.ACCOUNTS_URL === undefined || config.ACCOUNTS_KEY === undefined) {
          log.error('The accounts are needed: run this where the server is, with ACCOUNTS_URL and ACCOUNTS_KEY');
          return 2;
        }
        const apply = process.argv.includes('--apply');
        const found = await forgetDeletedUsers({
          store: drizzleStore(connection.db),
          accounts: httpAccounts({ url: config.ACCOUNTS_URL, key: config.ACCOUNTS_KEY }),
          log,
          apply,
        });
        log.info(
          apply
            ? "Deleted users' catalogue data was deleted"
            : "Deleted users' catalogue data found (--apply deletes it)",
          {
            users: found.users,
            missing: found.missing,
            ...(found.deleted !== null && { deleted: found.deleted }),
          },
        );
        return 0;
      }
      default: {
        // Docker stops a container with SIGTERM; the job in hand is finished first.
        const stop = new AbortController();
        for (const signal of ['SIGTERM', 'SIGINT'] as const) {
          process.once(signal, () => {
            stop.abort();
          });
        }
        // An invalid overrides file stops the worker before it starts, rather than crawling without them.
        const overrides = await readOverrides(config.PACKAGE_OVERRIDES_FILE);
        await workerOver(connection, overrides).run(stop.signal);
        return 0;
      }
    }
  } finally {
    await connection.close();
  }
}

main().then(
  code => {
    process.exitCode = code;
  },
  (error: unknown) => {
    log.error('The worker failed', { command, error });
    process.exitCode = 1;
  },
);
