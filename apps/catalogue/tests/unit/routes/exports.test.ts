import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROUTES = join(import.meta.dirname, '../../../src/routes');

/** What SvelteKit lets each kind of route file export, besides anything prefixed `_`. */
const ALLOWED: Readonly<Record<string, readonly string[]>> = {
  '+page.server.ts': ['load', 'prerender', 'csr', 'ssr', 'trailingSlash', 'config', 'actions', 'entries'],
  '+layout.server.ts': ['load', 'prerender', 'csr', 'ssr', 'trailingSlash', 'config'],
  '+server.ts': [
    'GET',
    'POST',
    'PUT',
    'PATCH',
    'DELETE',
    'OPTIONS',
    'HEAD',
    'fallback',
    'prerender',
    'trailingSlash',
    'config',
    'entries',
  ],
};

/** Every route file of a kind SvelteKit checks, by its path under the routes. */
function routeFiles(dir: string = ROUTES): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(found =>
    found.isDirectory() ? routeFiles(join(dir, found.name)) : found.name in ALLOWED ? [join(dir, found.name)] : [],
  );
}

/** The names a module exports, as written: `export const`, `function`, `async function`, `let` or `class`. */
const exportsOf = (source: string): string[] =>
  [...source.matchAll(/^export (?:const|let|class|(?:async )?function\*?) ([A-Za-z_$][\w$]*)/gm)].map(
    match => match[1] ?? '',
  );

// Regression: the admin packages page exported its page size, which SvelteKit refuses at run time, answering 500;
// the unit tests, importing the module itself, never saw it.
describe('the route files', () => {
  it('export only what SvelteKit lets them', () => {
    const files = routeFiles();
    expect(files.length).toBeGreaterThan(20);
    const refused = files.flatMap(file => {
      const kind = file.slice(file.lastIndexOf('/') + 1);
      const allowed = ALLOWED[kind] ?? [];
      return exportsOf(readFileSync(file, 'utf8'))
        .filter(name => !name.startsWith('_') && !allowed.includes(name))
        .map(name => `${relative(ROUTES, file)}: ${name}`);
    });
    expect(refused).toEqual([]);
  });
});
