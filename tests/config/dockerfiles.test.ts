import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * An application's image is built from its own directory and the workspace packages it depends on, each copied in by
 * name: its manifest, for the install, then all of it, for the build. A package it came to depend on but that is not
 * copied is not there to resolve, and the image fails to build only in CI.
 */

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

/** Each workspace library's directory, by its name: every one git tracks under `packages/`. */
const workspace = new Map(
  execFileSync('git', ['ls-files', '--', ':(glob)packages/*/package.json'], { encoding: 'utf8' })
    .split('\n')
    .filter(path => path !== '')
    .map(path => {
      const dir = path.slice(0, -'/package.json'.length);
      return [(JSON.parse(readFileSync(path, 'utf8')) as { name: string }).name, dir] as const;
    }),
);

/** The workspace packages an application depends on, and those they depend on, by directory. */
function workspaceDepsOf(dir: string, seen = new Set<string>()): Set<string> {
  const manifest = JSON.parse(readFileSync(`${dir}/package.json`, 'utf8')) as Manifest;
  for (const [name, range] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
    const found = workspace.get(name);
    if (!range.startsWith('workspace:') || found === undefined || seen.has(found)) continue;
    seen.add(found);
    workspaceDepsOf(found, seen);
  }
  return seen;
}

// Regression: the catalogue came to depend on @mondarth/catalogue-internal-contract, which the Dockerfile did not copy.
describe.each([
  ['apps/catalogue', 'Dockerfile'],
  ['apps/accounts', 'apps/accounts/Dockerfile'],
])("%s's image", (app, dockerfile) => {
  it('copies every workspace package it depends on: its manifest, then all of it', () => {
    const text = readFileSync(dockerfile, 'utf8');
    for (const dir of workspaceDepsOf(app)) {
      expect(text, dir).toContain(`COPY ${dir}/package.json ${dir}/`);
      expect(text, dir).toContain(`COPY ${dir} ${dir}`);
    }
  });
});
