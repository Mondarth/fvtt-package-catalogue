import { describe, expect, it } from 'vitest';

import {
  AccountsKey,
  AccountsSiteUrl,
  AccountsUrl,
  ApiKeys,
  ApiRatePerMinute,
  DatabaseUrl,
  InternalApiKeys,
  LogLevel,
  readConfig,
} from '../../../src/lib/server/config.js';

const DATABASE_URL = 'postgres://catalogue:secret@db:5432/catalogue';

describe('DatabaseUrl', () => {
  it.each([DATABASE_URL, 'postgresql://localhost/catalogue'])('accepts %s', url => {
    expect(DatabaseUrl.parse(url)).toBe(url);
  });

  it.each(['mysql://localhost/catalogue', 'catalogue'])('rejects %s', url => {
    expect(DatabaseUrl.safeParse(url).success).toBe(false);
  });
});

describe('InternalApiKeys', () => {
  it('reads the keys the accounts may call the internal API with, separated by commas, none if unset', () => {
    const key = 'k'.repeat(32);
    expect(InternalApiKeys.parse(`${key}, ${'j'.repeat(40)},`)).toEqual([key, 'j'.repeat(40)]);
    expect(InternalApiKeys.parse(undefined)).toEqual([]);
    expect(InternalApiKeys.parse('')).toEqual([]);
    // A key short enough to guess is refused.
    expect(InternalApiKeys.safeParse('short').success).toBe(false);
  });
});

describe('ApiKeys', () => {
  it('splits keys on commas, trimmed, dropping empty ones, each reaching every endpoint', () => {
    expect(ApiKeys.parse(' one, two ,,three ')).toEqual([
      { kind: 'full', key: 'one' },
      { kind: 'full', key: 'two' },
      { kind: 'full', key: 'three' },
    ]);
  });

  it("reads a module's key by its prefix", () => {
    expect(ApiKeys.parse('module:abc, full-key')).toEqual([
      { kind: 'module', key: 'abc' },
      { kind: 'full', key: 'full-key' },
    ]);
  });

  it.each(['', ' , ', undefined, 'module:'])('needs at least one key, not %j', value => {
    expect(ApiKeys.safeParse(value).success).toBe(false);
  });
});

describe('ApiRatePerMinute', () => {
  it('is 300 unless set, or set empty', () => {
    expect(ApiRatePerMinute.parse(undefined)).toBe(300);
    expect(ApiRatePerMinute.parse(' ')).toBe(300);
    expect(ApiRatePerMinute.parse('60')).toBe(60);
  });

  it.each(['0', '-1', '1.5', 'many'])('refuses %j', value => {
    expect(ApiRatePerMinute.safeParse(value).success).toBe(false);
  });
});

describe('the accounts', () => {
  it("are reached at an address, on the deployment's network and as visitors reach them, without a trailing slash", () => {
    expect(AccountsUrl.parse('http://accounts:3000/')).toBe('http://accounts:3000');
    expect(AccountsSiteUrl.parse('https://accounts.example.org/')).toBe('https://accounts.example.org');
    expect(AccountsUrl.safeParse('accounts:3000').success).toBe(false);
    expect(AccountsSiteUrl.safeParse('ftp://accounts.example.org').success).toBe(false);
  });

  it('are asked with a key of 32 characters or more', () => {
    expect(AccountsKey.parse('k'.repeat(32))).toBe('k'.repeat(32));
    expect(AccountsKey.safeParse('k'.repeat(31)).success).toBe(false);
  });
});

describe('LogLevel', () => {
  it('defaults to info', () => {
    expect(LogLevel.parse(undefined)).toBe('info');
  });

  it('rejects an unknown level', () => {
    expect(LogLevel.safeParse('verbose').success).toBe(false);
  });
});

describe('readConfig', () => {
  it("reads the accounts' address and the catalogue's key to them, for the commands that ask them, none if unset", () => {
    const key = 'k'.repeat(32);
    expect(readConfig({ DATABASE_URL, ACCOUNTS_URL: 'http://accounts:3000/', ACCOUNTS_KEY: key })).toMatchObject({
      ACCOUNTS_URL: 'http://accounts:3000',
      ACCOUNTS_KEY: key,
    });
    const without = readConfig({ DATABASE_URL, ACCOUNTS_URL: '', ACCOUNTS_KEY: '' });
    expect(without.ACCOUNTS_URL).toBeUndefined();
    expect(without.ACCOUNTS_KEY).toBeUndefined();
  });

  it("reads the worker's configuration, with defaults", () => {
    expect(readConfig({ DATABASE_URL })).toEqual({
      DATABASE_URL,
      LOG_LEVEL: 'info',
      MIGRATIONS_DIR: 'drizzle',
      CRAWL_MAX_REQUESTS: 5000,
      CRAWL_POLL_SECONDS: 5,
      REFRESH_MINUTES: 60,
      REFRESH_STALE_DAYS: 7,
      WARM_PER_HOUR: 300,
      OWN_MANIFEST_CHECK_MINUTES: 60,
      CACHE_ENTRIES: 5000,
      CRAWL_CONCURRENCY: 4,
      CRAWL_PER_HOST: 4,
      PACKAGE_OVERRIDES_FILE: 'overrides.json',
      FOUNDRY_INDEX_URL: 'https://r2.foundryvtt.com/package-api-public/index-latest.json',
      FOUNDRY_RELEASES_URL: 'https://foundryvtt.com/releases/',
    });
  });

  it('reads the tokens and the limits given', () => {
    expect(
      readConfig({
        DATABASE_URL,
        GITHUB_TOKEN: 'gh',
        GITLAB_TOKEN: 'gl',
        CRAWL_MAX_REQUESTS: '200',
        CRAWL_POLL_SECONDS: '30',
      }),
    ).toMatchObject({ GITHUB_TOKEN: 'gh', GITLAB_TOKEN: 'gl', CRAWL_MAX_REQUESTS: 200, CRAWL_POLL_SECONDS: 30 });
  });

  // Compose passes a variable left unset in .env as empty.
  it('takes an empty token as none', () => {
    const config = readConfig({ DATABASE_URL, GITHUB_TOKEN: '', GITLAB_TOKEN: '' });
    expect(config.GITHUB_TOKEN).toBeUndefined();
    expect(config.GITLAB_TOKEN).toBeUndefined();
  });

  it('refuses a budget that is not a whole number above none', () => {
    expect(() => readConfig({ DATABASE_URL, CRAWL_MAX_REQUESTS: '0' })).toThrow(/CRAWL_MAX_REQUESTS/);
    expect(() => readConfig({ DATABASE_URL, CRAWL_POLL_SECONDS: 'soon' })).toThrow(/CRAWL_POLL_SECONDS/);
    expect(() => readConfig({ DATABASE_URL, REFRESH_MINUTES: '-1' })).toThrow(/REFRESH_MINUTES/);
    expect(() => readConfig({ DATABASE_URL, REFRESH_STALE_DAYS: '1.5' })).toThrow(/REFRESH_STALE_DAYS/);
  });

  it('takes no warming an hour as warming off, and refuses less', () => {
    expect(readConfig({ DATABASE_URL, WARM_PER_HOUR: '0' }).WARM_PER_HOUR).toBe(0);
    expect(() => readConfig({ DATABASE_URL, WARM_PER_HOUR: '-1' })).toThrow(/WARM_PER_HOUR/);
  });

  it('names every variable that is wrong', () => {
    expect(() => readConfig({ LOG_LEVEL: 'loud' })).toThrow(/DATABASE_URL[\s\S]*LOG_LEVEL/);
  });
});
