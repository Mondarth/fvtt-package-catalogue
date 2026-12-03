import { readFileSync } from 'node:fs';
import { parseAllDocuments } from 'yaml';
import { describe, expect, it } from 'vitest';

/**
 * esbuild before 0.25.0 lets any website send requests to its development server and read the answers
 * (GHSA-67mh-4wv8-2f99). drizzle-kit 0.31's config loader, @esbuild-kit, pinned esbuild 0.18; pnpm-workspace.yaml
 * overrides it. This fails should anything bring an older esbuild back.
 */

interface Lockfile {
  packages?: Record<string, unknown>;
}

const esbuilds = parseAllDocuments(readFileSync('pnpm-lock.yaml', 'utf8'))
  .flatMap(document => Object.keys((document.toJS() as Lockfile | null)?.packages ?? {}))
  .flatMap(key => {
    const found = /^esbuild@(\d+)\.(\d+)\.\d+$/.exec(key);
    return found === null ? [] : [{ version: key, major: Number(found[1]), minor: Number(found[2]) }];
  });

describe('esbuild', () => {
  it('is in the lockfile at 0.25.0 or later alone', () => {
    expect(esbuilds.length).toBeGreaterThan(0);
    const older = esbuilds.filter(({ major, minor }) => major === 0 && minor < 25).map(({ version }) => version);
    expect(older).toEqual([]);
  });
});
