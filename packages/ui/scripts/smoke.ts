/**
 * The smoke test of `@mondarth/ui` as npm is given it: packaged (`svelte-package`) and packed, with the design tokens it
 * depends on packed too, then installed in a scratch folder outside the workspace's sources, and the Mondarth shell
 * rendered from it, on the server, as a consumer such as the documentation's Sphinx theme renders it. It fails if the
 * package does not install, an entry point its exports name is missing, or the shell renders without its pieces or
 * their styles.
 *
 * The scratch folder is in this package, so that Svelte and Vite resolve from its own node_modules: nothing is
 * downloaded. Run with `pnpm --filter @mondarth/ui smoke`.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer } from 'vite';

import type { Component } from 'svelte';
import type * as SvelteServer from 'svelte/server';

const ui = join(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = join(ui, '..', 'design-tokens');
const scratch = join(ui, '.smoke');

/**
 * Says what failed, and stops.
 * @param message - What failed
 */
function fail(message: string): never {
  process.stderr.write(`Smoke test of @mondarth/ui failed: ${message}\n`);
  process.exit(1);
}

/**
 * Runs a command, its output shown only if it fails.
 * @param command - The command
 * @param args - Its arguments
 * @param cwd - Where
 */
function run(command: string, args: readonly string[], cwd: string): void {
  try {
    execFileSync(command, args, { cwd, stdio: 'pipe' });
  } catch (error) {
    fail(`${command} ${args.join(' ')} in ${cwd}\n${String(error)}`);
  }
}

/**
 * Packs a package as npm would be given it, and unpacks it into the scratch folder's node_modules.
 * @param dir - The package's folder
 * @param name - Its name, under @mondarth
 */
function install(dir: string, name: string): void {
  const before = new Set(readdirSync(scratch));
  run('pnpm', ['pack', '--pack-destination', scratch], dir);
  const tarball = readdirSync(scratch).find(file => file.endsWith('.tgz') && !before.has(file));
  if (tarball === undefined) fail(`no tarball packed from ${dir}`);
  run('tar', ['-xzf', tarball, '-C', scratch], scratch);
  const target = join(scratch, 'node_modules', '@mondarth', name);
  mkdirSync(dirname(target), { recursive: true });
  renameSync(join(scratch, 'package'), target);
}

rmSync(scratch, { recursive: true, force: true });
mkdirSync(scratch);
run('pnpm', ['build'], tokens);
run('pnpm', ['package'], ui);
install(tokens, 'design-tokens');
install(ui, 'ui');

// The shell as an application frames a page: the documentation's brand, the page, and the footer with the version.
writeFileSync(
  join(scratch, 'Shell.svelte'),
  `<script>
  import { AppShell, Brand, FooterLinks } from '@mondarth/ui';
</script>

<AppShell skipLabel="Skip to the content">
  {#snippet header()}
    <Brand href="/" site="docs" name="Docs" label="Mondarth Docs: home" />
  {/snippet}
  <p>The page</p>
  {#snippet footer()}
    <FooterLinks links={[{ href: '/terms', label: 'Terms' }]} version={{ number: '1.2.3', label: 'Version 1.2.3' }} />
  {/snippet}
</AppShell>
`,
);

// Rendered on the server, its styles with it, as a static page is made: the packages processed by Vite, not Node, as
// the logos they import are SVG files.
const vite = await createServer({
  root: scratch,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true },
  plugins: [svelte({ compilerOptions: { css: 'injected' } })],
  ssr: { noExternal: ['@mondarth/ui', '@mondarth/design-tokens'] },
});
try {
  const { render } = (await vite.ssrLoadModule('svelte/server')) as typeof SvelteServer;
  const { default: Shell } = (await vite.ssrLoadModule('/Shell.svelte')) as { default: Component };
  const { body, head } = render(Shell);
  const expected: readonly [string, boolean][] = [
    ['the skip link', body.includes('Skip to the content')],
    ['the documentation brand', body.includes('data-site="docs"') && body.includes('Mondarth Docs: home')],
    ['its logo', body.includes('src="data:image/svg+xml') && body.includes('Mondarth%20Docs')],
    ['the page', body.includes('The page')],
    ['the footer, with the version', body.includes('Terms') && body.includes('1.2.3')],
    ["the shell's styles", head.includes('<style') && head.includes('.frame')],
  ];
  const missing = expected.filter(([, found]) => !found).map(([what]) => what);
  if (missing.length > 0) fail(`the shell rendered without ${missing.join(', ')}`);

  // Every entry point the published exports name loads.
  const index = (await vite.ssrLoadModule('@mondarth/ui')) as { SITES?: readonly string[] };
  if (index.SITES?.includes('docs') !== true) fail('SITES does not name the documentation');
  for (const entry of ['@mondarth/ui/dates', '@mondarth/ui/language']) await vite.ssrLoadModule(entry);
} catch (error) {
  fail(String(error));
} finally {
  await vite.close();
}

rmSync(scratch, { recursive: true, force: true });
process.stdout.write('Smoke test of @mondarth/ui: the packed package renders the shell.\n');
