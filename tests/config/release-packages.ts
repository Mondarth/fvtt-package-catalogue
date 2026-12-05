import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { GlobalConfig, PluginSpec } from 'semantic-release';

/** A workspace package and its semantic-release configuration. */
export interface PackageRelease {
  /** The package's directory, from the repository root. */
  dir: string;
  config: GlobalConfig;
}

/**
 * Whether a package is never released: private, as only the workspace uses it, such as the catalogue's internal
 * contract, and with no release configuration. A private one with one, as an application, is released (its image and
 * documentation); a public one must have one.
 *
 * @param dir - The package's directory
 * @returns Whether it is never released
 */
function unreleased(dir: string): boolean {
  const manifest = JSON.parse(readFileSync(resolve(dir, 'package.json'), 'utf8')) as { private?: boolean };
  return manifest.private === true && !existsSync(resolve(dir, 'release.config.js'));
}

/** The directory of every package in the workspace, as git tracks them. */
export const allPackageDirs: string[] = execFileSync(
  'git',
  ['ls-files', '--', ':(glob)apps/*/package.json', ':(glob)packages/*/package.json'],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter(path => path !== '')
  .map(path => dirname(path));

/**
 * The directory of every package in the workspace that is released: the applications under `apps/` and the libraries
 * under `packages/`, as git tracks them, so that a directory holding only what a tool generated is none; but not one
 * that is never released ({@link unreleased}).
 */
export const packageDirs: string[] = execFileSync(
  'git',
  ['ls-files', '--', ':(glob)apps/*/package.json', ':(glob)packages/*/package.json'],
  { encoding: 'utf8' },
)
  .split('\n')
  .filter(path => path !== '')
  .map(path => dirname(path))
  .filter(dir => !unreleased(dir));

/** Every workspace package with its release configuration. */
export async function packageReleases(): Promise<PackageRelease[]> {
  return Promise.all(
    packageDirs.map(async dir => {
      const file = pathToFileURL(resolve(dir, 'release.config.js')).href;
      const module = (await import(/* @vite-ignore */ file)) as { default: GlobalConfig };
      return { dir, config: module.default };
    }),
  );
}

/** The options a configuration passes to a plugin, or undefined when it does not use it. */
export function pluginOptions(config: GlobalConfig, name: string): Record<string, unknown> | undefined {
  for (const plugin of config.plugins as PluginSpec[]) {
    if (Array.isArray(plugin) && plugin[0] === name) return plugin[1] as Record<string, unknown>;
    if (plugin === name) return {};
  }
  return undefined;
}
