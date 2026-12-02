import { describe, expect, it } from 'vitest';

import { asset, resolve } from '../../../.storybook/app-paths.js';
import config, { appPathsStandIn } from '../../../.storybook/main.js';

import type { Plugin, UserConfig } from 'vite';

/**
 * Regression: the published Storybook's stories whose components or modules resolve a route (PackageList,
 * SearchFilters, projects-client.ts, saved-filters.ts, and so every story rendering them) failed to render, "__SVELTEKIT_PAYLOAD__ is not defined": a built Storybook bundled SvelteKit's own `$app/paths`, which reads
 * the payload of a page SvelteKit served. The Vitest stories passed, as Vite's development server gives SvelteKit's
 * stand-in for the module instead.
 */
describe("Storybook's $app/paths", () => {
  // Its alias comes from a plugin, as SvelteKit's `$app` does: Vite puts plugins' aliases before the config's, so an
  // alias in the config itself never reaches `$app/paths`, which SvelteKit's catches first.
  it("is its own stand-in, given by a plugin, so that it comes before SvelteKit's `$app`", async () => {
    const final = (await config.viteFinal?.({}, { configType: 'PRODUCTION' } as never)) as UserConfig | undefined;
    const plugin = (final?.plugins ?? [])
      .flat()
      .find(candidate => (candidate as Plugin | undefined)?.name === appPathsStandIn().name) as Plugin | undefined;
    const given = (plugin?.config as (() => UserConfig) | undefined)?.();
    const alias = given?.resolve?.alias as Record<string, string> | undefined;
    expect(alias?.['$app/paths']).toMatch(/\.storybook[/\\]app-paths\.ts$/);
    expect(final?.resolve?.alias).toBeUndefined();
  });

  it("resolves a route to its path, its parameters filled in, as the app's root serves it", () => {
    expect(resolve('/')).toBe('/');
    expect(resolve('/packages/[id]', { id: 'midi-qol' })).toBe('/packages/midi-qol');
    expect(resolve('/[[lang]]/about', {})).toBe('/about');
    expect(resolve('/docs/[...rest]', { rest: 'a/b' })).toBe('/docs/a/b');
    expect(resolve('/projects/[id=id]', { id: '7' })).toBe('/projects/7');
    expect(asset('/favicon.svg')).toBe('/favicon.svg');
  });
});
