import { packageRelease } from '../../release.base.js';

/**
 * semantic-release configuration for the accounts contract: versioned and tagged from the commits that change it, so
 * that the accounts app and the applications using it, deployed apart, can say which contract each speaks. Published
 * to npm, built into dist/, through trusted publishing, for the applications outside this repository, such as
 * docs.mondarth.com; the workspace's own use its source.
 *
 * @type {import('semantic-release').Options}
 */
export default packageRelease({
  prepare: ['pnpm build'],
  publishCmd: 'pnpm publish --no-git-checks',
  output: 'accounts-contract-tag',
});
