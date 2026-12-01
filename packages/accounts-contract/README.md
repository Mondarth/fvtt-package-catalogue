# @mondarth/accounts-contract

The contract between Mondarth's accounts and the applications that use them: who a token or a session cookie is for,
what a user's subscription entitles them to, and their use of a service, as zod schemas and types.

- `@mondarth/accounts-contract`: the schemas and types, and the `Accounts` interface.
- `@mondarth/accounts-contract/client`: `httpAccounts({ url, key })`, the accounts over their internal API, as an
  application reaches them with its internal API key.
- `@mondarth/accounts-contract/server`: the internal API's side, for the accounts app.

Its source is in [Mondarth/fvtt-package-catalogue](https://github.com/Mondarth/fvtt-package-catalogue), under
`packages/accounts-contract`.

## AI Disclosure

This package was written with AI assistance; all changes are human-reviewed.
