import { fileURLToPath } from 'node:url';

import { mergeConfig } from 'vite';

import type { StorybookConfig } from '@storybook/sveltekit';
import type { Plugin } from 'vite';

/**
 * Storybook for the catalogue's own components: where they are designed and reviewed, and, through the Vitest addon,
 * tested, as `@mondarth/ui`'s are. The SvelteKit framework gives the stories the app's Vite config (its `#lib` imports
 * and messages), and stands in for `$app`'s modules; `$app/paths`, which it does not, is stood in for here
 * (`app-paths.ts`).
 */
/** The plugin that has `$app/paths` resolve to Storybook's stand-in for it (`app-paths.ts`). */
export function appPathsStandIn(): Plugin {
  return {
    name: 'catalogue:storybook-app-paths',
    config: () => ({ resolve: { alias: { '$app/paths': fileURLToPath(new URL('app-paths.ts', import.meta.url)) } } }),
  };
}

const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(svelte|ts)'],
  addons: ['@storybook/addon-svelte-csf', '@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: '@storybook/sveltekit',
  core: { disableTelemetry: true },
  // A plugin's alias, as the SvelteKit framework's own stand-ins are: Vite puts the aliases plugins give before the
  // config's, and SvelteKit's plugin gives `$app`, every one of its modules, its own. An alias in the config itself
  // comes after it, and is never reached.
  viteFinal: config => mergeConfig(config, { plugins: [appPathsStandIn()] }),
};

export default config;
