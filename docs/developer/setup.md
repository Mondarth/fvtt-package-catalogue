# Setting up

You need Node.js 26 or later, [pnpm](https://pnpm.io) 12 and Docker. The documentation builds in a container, with
mystmd and Mondarth's toolchain image: nothing of it is installed on the host.

:::{note}
Mondarth generally stays on the latest LTS release of Node.js, where practicable, its published packages included. The version a repository runs is in its `.nvmrc`, which CI reads and which a version manager such as fnm or nvm picks up.
:::

The catalogue and the accounts run side by side, each with its own database: the catalogue on
<http://localhost:5173>, the accounts, where you sign in, on <http://localhost:5174>. Browsers share cookies between a
host's ports, so the accounts' session cookie signs you in to the catalogue too, as the cookie on the parent domain
does in a deployment.

```shell
pnpm install                                # also installs the git hooks
cp apps/catalogue/.env.example apps/catalogue/.env
cp apps/accounts/.env.example apps/accounts/.env
pnpm --filter @mondarth/fvtt-package-catalogue db:start     # PostgreSQL on localhost:55432
pnpm --filter @mondarth/fvtt-package-catalogue db:migrate
pnpm --filter @mondarth/accounts db:start                   # PostgreSQL on localhost:55434
pnpm --filter @mondarth/accounts db:migrate
pnpm dev:accounts                           # http://localhost:5174, in one terminal
pnpm dev                                    # http://localhost:5173, in another
```

`db:stop` stops a database; its data is kept in a volume until `docker compose -f compose.dev.yaml down -v`.

## Running the worker while developing

`pnpm dev` serves the catalogue alone: nothing crawls. What it queues, such as a package a lookup or a project's plan
asks for that the catalogue does not hold, waits in `crawl_requests` until a worker takes it, so a plan says the
catalogue is still reading until then. Run the worker against the development database to clear the queue:

```shell
cd apps/catalogue
pnpm build                                          # the worker is built with the server
node --env-file=.env build/worker/main.js drain     # crawls what is due now, then exits
```

`drain` does what is due and stops; `run` keeps going, as a deployment's worker does, crawling what is queued as it
comes and refreshing the catalogue on its schedule (stop it with Ctrl+C). Either crawls the web, Foundry VTT's index
and the manifests packages give, so a queue of many packages takes some minutes. Build again after changing the
worker's code.

## Signing in while developing

Signing in, profiles, subscriptions and payments are the accounts' (`apps/accounts`): what follows is of their
development server, and their `.env`. The accounts' development server signs in without any real provider. `pnpm dev` serves a stand-in one at `/__dev/provider`, and
the sign-in page offers it as **Sign in with Test provider**. It asks who to sign in as, from a few made-up users
(Ada Lovelace, Grace Hopper, Alan Turing, Katherine Johnson and Linus Torvalds, who has a picture), or someone new each
time. Each user is a profile of its own in the development database, so signing out and in as another tries the site
as several people: nicknames one of them has taken, for one.

It exists on the development server alone: a Vite plugin in `vite.config.ts` serves it (`apply: 'serve'`), before
SvelteKit, and the server offers it only when `import.meta.env.DEV` is set (`accounts/dev-provider.ts`). A build has
neither. Setting a real provider's id and secret in `.env` (`AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`, and so on for
Google, Discord and Patreon) offers it beside the stand-in, through an app whose callback is
`http://localhost:5174/auth/callback/<provider>`.

### Patreon while developing

Without a Patreon app in `.env`, the development server stands in for Patreon too, at `/__dev/patreon`
(`accounts/dev-patreon.ts`), so that linking it and being subscribed by a pledge can be tried without Patreon. The
sign-in page offers **Sign in with Patreon**, and the **Subscription** page **Link your Patreon**; either asks which
made-up patron to be:

| Patron          | Pledges to start with              |
| --------------- | ---------------------------------- |
| `patron-ada`    | £5.00, an active patron            |
| `patron-grace`  | £2.00, an active patron            |
| `patron-alan`   | £5.00, but the payment was declined |
| `patron-katherine` | nothing: a former patron        |
| `patron-linus`  | nothing: no member                 |

1. Sign in as an admin (a made-up user whose database id is in `ADMIN_USER_IDS`, as the deployment guide's Admins
   says), and, on the admin pages' **Subscriptions** page, **List the tiers from Patreon** (the stand-in's: Supporter £3, Patron £5, and Founder £10, no longer offered) and tick what each gives. Each patron's pledge is of the dearest tier it reaches.
2. On your **Subscription** page, **Link your Patreon**, and choose a patron.
3. Change pledges on `/__dev/patreon/`: **Set** a status and an amount in pence, or **Fail** to have Patreon fail for
   that patron (its last answer still counts for three days). Then **Ask Patreon again** on the Subscription page.

Its campaign is `dev-campaign`, unless `PATREON_CAMPAIGN_ID` is set. The pledges start afresh as the server restarts;
the tokens it gave keep working. Setting `AUTH_PATREON_ID` and `AUTH_PATREON_SECRET` uses the real Patreon instead,
with `PATREON_CAMPAIGN_ID`.

### Stripe while developing

Stripe has no stand-in on the development server: a Stripe sandbox, with Managed Payments set up, sells nothing for
real, and its test cards pay as real ones would.

1. In the sandbox's dashboard, make a restricted key that may write Checkout Sessions, Products and Prices, and set it
   as `STRIPE_SECRET_KEY` in `.env`.
2. Forward the sandbox's events to the development server with the [Stripe CLI](https://docs.stripe.com/stripe-cli):
   `stripe listen --events checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed,checkout.session.expired,charge.refunded,charge.dispute.created,charge.dispute.updated,charge.dispute.closed --forward-to localhost:5174/webhooks/stripe`
   (recent versions of the CLI need the events named). It prints a signing secret, `whsec_…`: set it as
   `STRIPE_WEBHOOK_SECRET`, and start the server again.
3. As an admin, make an offer with a price in pounds, such as `GBP 30.00`: it is made a Product and Price in the
   sandbox.
4. On your **Subscription** page, tick the consent (one for every offer, which each **Buy** waits for) and **Buy** it, and pay with a test card, such as
   `4242 4242 4242 4242` with any future date and CVC. The time is added once the forwarded event arrives.

5. To try a refund, **Cancel and ask for a refund** on the **Subscription** page, and confirm it: bought within 14 days,
   it is refunded at once (the restricted key needs Refunds write too), and its time comes off the subscription as the
   forwarded `charge.refunded` arrives. A request older than that, which asks a reason, is listed on the admin pages'
   **Subscriptions** page, to make from the sandbox's dashboard (**Refund in Stripe**). A dispute can be tried with Stripe's test card for
   disputes, `4000 0000 0000 0259`.

The accounts' end-to-end tests stand in for Stripe's API instead (`apps/accounts/tests/e2e/fake-stripe.ts`, by
`STRIPE_API_URL`).

## Commands

From the repository root:

| Command                   | What it does                                                          |
| ------------------------- | --------------------------------------------------------------------- |
| `pnpm typecheck`          | Types, with TypeScript 7 (`typecheck:fallback` uses TypeScript 6)      |
| `pnpm check`              | `svelte-check`; warnings fail                                         |
| `pnpm lint`               | ESLint; warnings fail                                                 |
| `pnpm format:check`       | Formatting (`pnpm format` fixes it)                                   |
| `pnpm test`               | The repository's tooling tests, then each package's unit tests        |
| `pnpm test:coverage`      | Unit tests with coverage; fails below the thresholds                  |
| `pnpm build`              | The contract, the catalogue's server and worker, and the accounts     |
| `pnpm test:e2e`           | Playwright against the build (see [](testing.md))                     |
| `pnpm docs:developer:build` | This documentation, with mystmd in the Mondarth toolchain image; warnings fail |
| `pnpm docs:developer:dev` | This documentation with live reload, on <http://localhost:8000>       |

`pnpm build` needs each application's environment set, as SvelteKit validates it while it builds (see
{ref}`environment`): the catalogue's `DATABASE_URL`, `API_KEYS`, `ACCOUNTS_URL`, `ACCOUNTS_SITE_URL` and `ACCOUNTS_KEY`,
and the accounts' `DATABASE_URL`, `AUTH_SECRET`, `SITE_URL`, `INTERNAL_API_KEYS`, `CATALOGUE_URL` and `CATALOGUE_KEY`. Each `.env` from its
`.env.example` does, for its own application.
