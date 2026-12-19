# Setting up the repository on GitHub

What the workflows need of `Mondarth/fvtt-package-catalogue`, in the order it was set up.

## Branches and rulesets

- Push `main` and `dev` first, so that there are branches for the rulesets: one empty commit on both is enough. The
  project then arrives through a pull request into `dev`.
- The default branch is `dev`. The first push makes it `main`: change it under Settings → General.
- Turn on **Automatically delete head branches**, as EMMA and pdt have it. It never deletes `dev` or `main`, the
  heads of the release pull request and of the one that brings `dev` up to date: `dev` is the default branch, and both
  rulesets forbid deleting their branch, which stops GitHub's automatic deletion too.
- A ruleset for each of `dev` and `main`:
  - changes only through pull requests, merged with **merge commits only** (semantic-release reads every commit);
  - no deletion, no force pushes;
  - the **CI passed** and **E2E passed** checks required;
  - the release App on the bypass list.
- Once the checks have run once (on the first pull request), set each check's source to **GitHub Actions** in both
  rulesets. GitHub cannot offer the source before the check exists. Without it, any app or status of the same name
  would satisfy the ruleset.

## The release App

A GitHub App, installed on the repository with **Contents: read and write**, **Issues: read and write** and **Pull
requests: read and write**. Its token lets semantic-release push the release commits to `main` and the workflow bring
`dev` up to date. The catalogue uses `mondarth-emma-release`, as EMMA does. It is installed on selected repositories,
so add this one under the App's **Repository access**.

| Name                      | Kind     | Value                                     |
| ------------------------- | -------- | ----------------------------------------- |
| `RELEASE_APP_CLIENT_ID`   | Variable | The App's client ID                       |
| `RELEASE_APP_PRIVATE_KEY` | Secret   | A private key of the App                  |
| `CODECOV_TOKEN`           | Secret   | The repository's Codecov token (optional) |

## Security and Actions

- Settings → Code security: Dependabot alerts and security updates, secret scanning with push protection, and
  **private vulnerability reporting**, which `SECURITY.md` and the issue templates send reporters to. Code scanning
  stays on the CodeQL workflow (not the default setup).
- Settings → Actions → General → Workflow permissions: **Read repository contents and packages permissions**. Every
  workflow asks for what it writes.

(release-tags)=

## Release tags

semantic-release finds each package's last version from its tags, `<package name>-v<version>`, and releases a
package with no tag as `1.0.0`. So each package starts from a `v0.0.0` tag on `main`, made by hand:

```shell
git tag -a @mondarth/fvtt-package-catalogue-contract-v0.0.0 -m "…" <commit on main>
git tag -a @mondarth/fvtt-package-catalogue-v0.0.0 -m "…" <commit on main>
git push origin refs/tags/@mondarth/fvtt-package-catalogue-contract-v0.0.0 refs/tags/@mondarth/fvtt-package-catalogue-v0.0.0
```

Their first releases are then `0.1.0` (or `0.0.1`). A package added later starts from a tag of its own in the same
way.

(npm-trusted-publisher)=

## npm trusted publishing

The release workflow publishes `@mondarth/fvtt-package-catalogue-contract`, `@mondarth/accounts-contract`,
`@mondarth/design-tokens` and `@mondarth/ui` without a token: npm trusts the repository's release workflow instead, through OIDC. That trust is set
per package, and only for a package that already exists, so each package is created by hand first, as below for the
contract (for the design tokens, `pnpm --filter @mondarth/design-tokens build` and `cd packages/design-tokens`; for the
shared UI, `pnpm --filter @mondarth/ui package` and `cd packages/ui`). The accounts' contract was released, at
`1.0.0`, before it was published: its first publish is that version, not a placeholder, made once the change that makes
it publishable is on `dev` (`pnpm --filter @mondarth/accounts-contract build`, `cd packages/accounts-contract`,
`pnpm publish --access public --no-git-checks`).

1. **Have the scope.** `@mondarth` belongs to the npm organisation `mondarth`; publish as one of its owners, with
   two-factor authentication on.
2. **Log in with pnpm.** pnpm 12 keeps its own credentials, in `~/.config/pnpm/auth.ini`, and does not read
   `~/.npmrc`'s: `npm login` alone leaves pnpm with whatever token it had, and a stale one fails the publish with
   `404 Not Found`. So log in through pnpm, and check:

   ```shell
   pnpm login
   pnpm whoami
   ```

   npm itself refuses to run inside the repository (the workspace's `devEngines` asks for pnpm), so run any `npm`
   command from another directory, such as `cd ~ && npm …`.
3. **Publish a placeholder,** with the package at version `0.0.0`. `--no-git-checks` lets it go from a branch other
   than `main`:

   ```shell
   pnpm --filter @mondarth/fvtt-package-catalogue-contract build
   cd packages/catalogue-contract
   pnpm publish --access public --no-git-checks
   ```

   The registry asks for your second factor. From a shell that is not interactive, such as Claude Code's `!` prompt,
   pnpm cannot ask: give your authenticator's current code with `--otp <code>`, or run the command in a terminal of
   your own.

   npm stages publishes for approval, but a brand-new package cannot be staged, so creating the package publishes a
   stub, `0.0.0-stage` (a `package.json` and the README), as well as `0.0.0`. Neither is staged: `npm stage list`
   shows nothing to approve.

   A new package can take several minutes to appear: until then, `npm view` and the registry answer 404, even though
   the publish succeeded and the package's settings on npmjs.com are already there.
4. **Add the trusted publisher.** On npmjs.com, the package's **Settings** → **Trusted publishing** → **GitHub
   Actions**, with permission to publish (not only to stage):

   | Field                | Value                    |
   | -------------------- | ------------------------ |
   | Organization or user | `Mondarth`               |
   | Repository           | `fvtt-package-catalogue` |
   | Workflow filename    | `release.yml`            |
   | Environment name     | leave empty              |

   npm does not check these when you save them. A mistake only shows when the release fails to publish; reading them
   back (`npm trust list <package>`) needs your second factor.
5. **Release** (see [](ci-cd.md)), and check the version on npm: published by GitHub Actions, with an attestation.
6. **Stop token publishing.** Set the package's **Publishing access** to **Require two-factor authentication and
   disallow tokens**. Trusted publishing keeps working, and nothing else can publish without your second factor.
7. **Deprecate the placeholders**, which the release left beside it:

   ```shell
   cd ~ && npm deprecate "@mondarth/fvtt-package-catalogue-contract@0.0.0-stage" "Placeholder stub, with no code: use 0.1.0 or later" --otp <code>
   cd ~ && npm deprecate "@mondarth/fvtt-package-catalogue-contract@0.0.0" "Placeholder published to set up trusted publishing: use 0.1.0 or later" --otp <code>
   ```

There is no provenance: npm attests it only for a package published from a public repository, and this one is
private. Nothing asks for it (no `--provenance`, no `publishConfig.provenance`), so the publish goes ahead without it.

(the-container-image)=
## The container image

The release workflow pushes `ghcr.io/mondarth/fvtt-package-catalogue` with its own `GITHUB_TOKEN`. The first release
(0.1.0) created the package and linked it to the repository, from the image's `org.opencontainers.image.source` label.

The package is **private**: only those given access can pull it, and the server signs in to pull it (see
[Deploying it](../user/deployment.md#setting-up)). Set its visibility under the organisation's **Packages** →
`fvtt-package-catalogue` → **Package settings** → **Change visibility**; there is no API for it. Check it with a pull
that has no credentials at all, which should be refused:

```shell
mkdir -p /tmp/anon && echo '{}' > /tmp/anon/config.json
DOCKER_CONFIG=/tmp/anon docker pull ghcr.io/mondarth/fvtt-package-catalogue:latest   # denied
```

A private package's storage counts towards the organisation's, 2 GB on Team, which Actions' artifacts share, and each
release adds up to about 130 MB (65 MB for each platform, less what it shares with earlier ones). After each image it publishes, the release workflow calls
*Prune container images* (`prune-images.yml`, `scripts/prune-images.ts`), which keeps the newest ten releases, every
version that a moving tag (`latest`, `0`, `0.5`) still names, and the platform images and attestations each of those is
made of, and deletes the rest. It can be run by hand too (Actions → *Prune container images* → *Run workflow*), as a dry
run unless that is unticked, with another number to keep; its job summary lists what it deleted or would delete.

Deleting a version needs the repository to have the **Admin** role on the package: **Package settings** → **Manage
Actions access**. The repository that first published the package is given it; if the pruning is refused with 403, add
the repository there with **Admin**.

## Pages

Settings → Pages → Source: **GitHub Actions**. The `github-pages` environment deploys from `main` only.
