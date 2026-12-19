# CI and releases

| Workflow                | When                                         | What                                                                 |
| ----------------------- | -------------------------------------------- | -------------------------------------------------------------------- |
| `dev.yml` (Dev CI)      | Pull requests; pushes to `dev`; from release | Commit messages, type checks, svelte-check, lint, unit tests with coverage, build, image build, docs; **CI passed** |
| `e2e.yml` (E2E)         | Pull requests; pushes to `dev`; from release | Playwright: `api`, `chromium`, `firefox`, `webkit`, one runner each; **E2E passed** |
| `release.yml` (Release) | Pushes to `main`; by hand                    | Dev CI and E2E, then semantic-release, the image, `dev` brought up to date, Pages |
| `docs.yml`              | From Dev CI                                  | Builds this documentation in Docker                                  |
| `prune-images.yml`      | From release; by hand                        | Deletes the image's old versions, keeping the newest ten releases    |
| `codeql.yml`            | Pushes, pull requests, weekly                | CodeQL                                                               |
| `dependency-review.yml` | Pull requests                                | Refuses dependencies with known vulnerabilities                      |

Superseded runs of a pull request are cancelled.

E2E installs each browser's system libraries with apt, from the runner's Ubuntu mirror, which now and then stalls. An
install that takes over five minutes is stopped and tried once more, with a warning in the run's summary; if the second
try fails too, re-run the failed job. `timeout` cannot reach the `apt-get` that `sudo` runs, so the step stops it
itself, and waits for dpkg's locks, before the second try. The tests in `tests/config/release-workflow.test.ts` run the
step's script with `timeout` and `sudo` stubbed.

## Releasing

Merge the pull request from `dev` into `main`. The release workflow then:

1. runs Dev CI and E2E in full; nothing is released unless both pass;
2. runs semantic-release in each package that has a `release` script, as each package with a `release.config.js` must
   (`pnpm release`); a workspace-only package, such as the catalogue's internal contract, has neither. Each package with commits that call for one gets a version,
   a changelog entry, a tag and a GitHub release. The catalogue's contract, the accounts' contract, the design tokens and
   the shared UI are published to npm through trusted publishing;
3. if the catalogue was released, builds its image from the release's tag for `linux/amd64` and `linux/arm64`, and
   pushes it to `ghcr.io/mondarth/fvtt-package-catalogue` as `<version>`, `<major>.<minor>`, `<major>` and `latest`,
   then deletes its old versions (see [the container image](github-setup.md#the-container-image));
4. merges `main` back into `dev`, or opens a pull request to;
5. publishes the documentation to GitHub Pages.

`pnpm release:dry-run` shows what would be released, without releasing it.

## Documentation

The repository has three documentation sets, each set up by `@mondarth/create-docs`
([Mondarth/docs](https://mondarth.github.io/docs/developer/create-docs/)), written in MyST Markdown and built with
mystmd in the Mondarth toolchain image (`ghcr.io/mondarth/myst`):

| Set | Folder | Published |
| --- | --- | --- |
| `catalogue/developer` | `docs/` | to GitHub Pages, with the Storybooks, by the release workflow (step 5): its own workflow only builds it on pull requests (`--publish self`) |
| `mondarth/catalogue` | `apps/catalogue/docs/` | to docs.mondarth.com, at each release of the catalogue (`@mondarth/fvtt-package-catalogue-v*`), or by hand |
| `mondarth/accounts` | `apps/accounts/docs/` | to docs.mondarth.com, at each release of the accounts (`@mondarth/accounts-v*`), or by hand |

`pnpm docs:<set>:build` builds a set and `pnpm docs:<set>:dev` previews it (`developer`, `catalogue`, `accounts`). The
public sets upload with keys of their own, the repository's secrets `MONDARTH_DOCS_KEY_MONDARTH_CATALOGUE` and
`MONDARTH_DOCS_KEY_MONDARTH_ACCOUNTS`; `pnpm docs:<set>:check` checks a set's setup. `pnpm exec create-docs --dir <folder>`
brings a set's generated files up to date. A set's `myst.yml` lists its pages (`project.toc`): a page left out is not
built, and one listed as `hidden: true` is built but kept out of the contents, as the developer guide's `user/api.md`,
which redirects, is.

The tests in `tests/config/` check that this wiring holds together: each package's release configuration, the
workflows' jobs and outputs, the deployment's networks, the compose projects' names, and that every third-party action
is pinned to a commit.
