import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse, parseAllDocuments } from 'yaml';
import { describe, expect, it } from 'vitest';

/**
 * The jobs that run browsers run in Playwright's own image, its browsers and all they need already there: installing
 * them through apt stalled on a slow Ubuntu mirror often enough, most evenings after about 18:00 UTC, to fail a run more
 * often than not. The image's browsers are one Playwright release's, so its version must be the lockfile's Playwright:
 * Dependabot moves the packages, not the image, and this fails a bump that leaves it behind.
 *
 * A job in a container cannot run `docker compose`, so the end-to-end tests' PostgreSQL are the jobs' service
 * containers, as tests/e2e/compose.yaml defines them for a run on a developer's machine.
 */

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  env?: Record<string, string>;
}
interface Service {
  image?: string;
  env?: Record<string, string>;
  options?: string;
}
interface Job {
  container?: { image?: string; options?: string };
  services?: Record<string, Service>;
  steps?: Step[];
}
interface Workflow {
  jobs: Record<string, Job>;
}
interface Compose {
  services: Record<string, { image?: string; environment?: Record<string, string> }>;
}
interface Lockfile {
  packages?: Record<string, unknown>;
}

const workflow = (name: string) => parse(readFileSync(`.github/workflows/${name}`, 'utf8')) as Workflow;
const e2e = workflow('e2e.yml');
const dev = workflow('dev.yml');

/** The versions of Playwright the lockfile holds: pnpm 12 writes it as more than one document. */
const playwrightVersions = new Set(
  parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8'))
    .flatMap(document => Object.keys((document.toJS() as Lockfile | null)?.packages ?? {}))
    .flatMap(key => /^'?(?:@playwright\/test|playwright|playwright-core)@(\d+\.\d+\.\d+)/.exec(key)?.[1] ?? []),
);

const browserJobs: [string, Job | undefined][] = [
  ['e2e.yml e2e', e2e.jobs.e2e],
  ['e2e.yml accounts', e2e.jobs.accounts],
  ['dev.yml unit', dev.jobs.unit],
];

describe("the browsers' jobs", () => {
  it('have one release of Playwright to match', () => {
    expect(playwrightVersions.size).toBe(1);
  });

  it.each(browserJobs)('%s runs in the image of the release the tests run with, not as root', (_, job) => {
    const image = job?.container?.image ?? '';
    const version = /^mcr\.microsoft\.com\/playwright:v(\d+\.\d+\.\d+)-noble$/.exec(image)?.[1];
    expect(version, image).toBeDefined();
    expect([...playwrightVersions]).toEqual([version]);
    // Firefox will not run as root, the image's user.
    expect(job?.container?.options).toContain('--user 1001');
  });

  it('install no browser: the image has them', () => {
    const workflows = readdirSync('.github/workflows').map(name => readFileSync(`.github/workflows/${name}`, 'utf8'));
    for (const text of workflows) expect(text).not.toMatch(/playwright install|install-browser/);
    expect(existsSync('.github/actions/install-browser')).toBe(false);
  });
});

/** The URL of a service's database, as the tests are told it: by its name, on the job's network. */
function urlOf(name: string, service: Service | undefined): string {
  const env = service?.env ?? {};
  return `postgres://${env.POSTGRES_USER ?? ''}:${env.POSTGRES_PASSWORD ?? ''}@${name}:5432/${env.POSTGRES_DB ?? ''}`;
}

describe.each([
  {
    job: 'e2e',
    compose: 'apps/catalogue/tests/e2e/compose.yaml',
    urls: { E2E_DATABASE_URL: 'db', E2E_ACCOUNTS_DATABASE_URL: 'accounts-db' },
  },
  { job: 'accounts', compose: 'apps/accounts/tests/e2e/compose.yaml', urls: { E2E_DATABASE_URL: 'db' } },
])("the $job job's PostgreSQL", ({ job, compose, urls }) => {
  const services = e2e.jobs[job]?.services ?? {};
  const local = (parse(readFileSync(compose, 'utf8')) as Compose).services;

  it('is the services of its compose file, as a run on a developer machine has them', () => {
    expect(Object.keys(services).sort()).toEqual(Object.keys(local).sort());
    for (const [name, service] of Object.entries(services)) {
      expect(service.image, name).toBe(local[name]?.image);
      expect(service.env, name).toEqual(local[name]?.environment);
      // In memory, as the compose file's, and healthy before the steps begin.
      expect(service.options, name).toMatch(/--tmpfs \/var\/lib\/postgresql/);
      expect(service.options, name).toMatch(/--health-cmd/);
    }
  });

  it('is what the tests are told to use', () => {
    const run = e2e.jobs[job]?.steps?.find(step => step.name === 'Run Playwright');
    for (const [variable, name] of Object.entries(urls))
      expect(run?.env?.[variable], variable).toBe(urlOf(name, services[name]));
  });

  it('is started and stopped by the job, not by compose, which a container cannot run', () => {
    const runs = (e2e.jobs[job]?.steps ?? []).map(step => step.run ?? '').join('\n');
    expect(runs).not.toMatch(/e2e:db|docker/);
  });
});
