import { packageRelease } from '../../release.base.js';

/**
 * semantic-release configuration for the shared Svelte pieces: versioned and tagged from the commits that change them,
 * so that each application's release notes can say which it was built with, and published to npm, packaged by
 * svelte-package into dist/, for those outside the workspace, such as the documentation's Sphinx theme, which renders
 * the shell with them.
 *
 * @type {import('semantic-release').Options}
 */
export default packageRelease({
  prepare: ['pnpm package'],
  publishCmd: 'pnpm publish --no-git-checks',
  output: 'ui-tag',
});
