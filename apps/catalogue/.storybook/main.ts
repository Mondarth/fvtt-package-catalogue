import type { StorybookConfig } from '@storybook/sveltekit';

/**
 * Storybook for the catalogue's own components: where they are designed and reviewed, and, through the Vitest addon,
 * tested, as `@mondarth/ui`'s are. The SvelteKit framework gives the stories the app's Vite config (its `#lib` imports
 * and messages), and stands in for `$app`'s modules.
 */
const config: StorybookConfig = {
  stories: ['../src/**/*.mdx', '../src/**/*.stories.@(svelte|ts)'],
  addons: ['@storybook/addon-svelte-csf', '@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: '@storybook/sveltekit',
  core: { disableTelemetry: true },
};

export default config;
