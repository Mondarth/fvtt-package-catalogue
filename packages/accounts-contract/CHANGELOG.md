## [@mondarth/accounts-contract-v1.2.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/%40mondarth%2Faccounts-contract-v1.2.0...%40mondarth%2Faccounts-contract-v1.2.1) (2026-12-20)

### Build System

* **deps:** move to Node.js 26 ([43336d7](https://github.com/Mondarth/fvtt-package-catalogue/commit/43336d7770e09e96fa4cde2b7c33e4a76d6cfe02))
* **deps:** require Node.js 26 for the published packages ([bc8c037](https://github.com/Mondarth/fvtt-package-catalogue/commit/bc8c037442a8695d69f5b1a298cfcf8a287bd380))

## [@mondarth/accounts-contract-v1.2.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/accounts-contract-v1.1.0...@mondarth/accounts-contract-v1.2.0) (2026-12-05)

### Features

* **accounts-contract:** ask which users there are not ([372f75d](https://github.com/Mondarth/fvtt-package-catalogue/commit/372f75d685236ec326be615b514ea0a14187fc51))

## [@mondarth/accounts-contract-v1.1.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/accounts-contract-v1.0.0...@mondarth/accounts-contract-v1.1.0) (2026-12-01)

### Features

* **accounts-contract:** publish the contract to npm ([f40a368](https://github.com/Mondarth/fvtt-package-catalogue/commit/f40a368672eb236e77377b678c2671fde99efe5c))

### Build System

* **deps-dev:** Bump @types/node from 24.19.2 to 24.19.4 ([81019fd](https://github.com/Mondarth/fvtt-package-catalogue/commit/81019fd5f29e7e9f9fa1282631b856207b5b738c))

## [@mondarth/accounts-contract-v1.0.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/accounts-contract-v0.2.0...@mondarth/accounts-contract-v1.0.0) (2026-11-28)

### ⚠ BREAKING CHANGES

* **accounts-contract:** the internal API is at /internal/v2. An entitlement
request takes a service, Accounts.entitlement(user, service) asks for
one, and an entitlement names its service.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UA1qqNRDRFhNJN4hrKAt9A

### Features

* **accounts-contract:** ask what a user may use of a service ([a9cbffe](https://github.com/Mondarth/fvtt-package-catalogue/commit/a9cbffead9859ae1e6daacb5223e8fbbcd3da564))

### Build System

* **deps-dev:** Bump the vite group across 1 directory with 4 updates ([f46c87b](https://github.com/Mondarth/fvtt-package-catalogue/commit/f46c87b3b9f7db7aeb242fc854dead887f234215))

## [@mondarth/accounts-contract-v0.2.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/accounts-contract-v0.1.0...@mondarth/accounts-contract-v0.2.0) (2026-11-26)

### Features

* **accounts-contract:** sign out through the internal API ([d48e4d6](https://github.com/Mondarth/fvtt-package-catalogue/commit/d48e4d632908cda8f585ce3003ebfe453e5fb6f8))

## [@mondarth/accounts-contract-v0.1.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/accounts-contract-v0.0.0...@mondarth/accounts-contract-v0.1.0) (2026-11-24)

### Features

* **accounts:** serve the accounts' internal API, and a client of it ([8d30e37](https://github.com/Mondarth/fvtt-package-catalogue/commit/8d30e37a1211f95537abeb399ff20f4276e50f55))
