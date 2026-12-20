## [@mondarth/fvtt-package-catalogue-v0.22.3](https://github.com/Mondarth/fvtt-package-catalogue/compare/%40mondarth%2Ffvtt-package-catalogue-v0.22.2...%40mondarth%2Ffvtt-package-catalogue-v0.22.3) (2026-12-20)

### Build System

* **deps-dev:** Bump @inlang/paraglide-js from 3.2.2 to 3.5.1 ([6b114db](https://github.com/Mondarth/fvtt-package-catalogue/commit/6b114dbda6b889fdfda7d4cc0a8f1788ef42cc2d))
* **deps-dev:** Bump the database group across 1 directory with 2 updates ([8980d9f](https://github.com/Mondarth/fvtt-package-catalogue/commit/8980d9ff8f647e7a7ecca4a117bde3bbb120ecfa))
* **deps-dev:** Bump the svelte group across 1 directory with 6 updates ([52eab45](https://github.com/Mondarth/fvtt-package-catalogue/commit/52eab45dd4bdd7fcfaccaebb5da7caf6990db526))
* **deps-dev:** Bump vite ([018b364](https://github.com/Mondarth/fvtt-package-catalogue/commit/018b364f3917358e4084119fd121660329a72e9b))
* **deps-dev:** move to Playwright 1.66 ([ae95c63](https://github.com/Mondarth/fvtt-package-catalogue/commit/ae95c63781cd65508e0743c79c08071a92f0b7bc)), references [#272](https://github.com/Mondarth/fvtt-package-catalogue/issues/272)
* **deps-dev:** move to Storybook 11 ([1aa28f7](https://github.com/Mondarth/fvtt-package-catalogue/commit/1aa28f73e035b67a2e9bfafd242b839143b19def)), references [#273](https://github.com/Mondarth/fvtt-package-catalogue/issues/273)
* **deps:** move to Node.js 26 ([43336d7](https://github.com/Mondarth/fvtt-package-catalogue/commit/43336d7770e09e96fa4cde2b7c33e4a76d6cfe02))
* **repo:** keep the storybook.lock files Storybook 11 writes ([c8cd792](https://github.com/Mondarth/fvtt-package-catalogue/commit/c8cd7927f6289ff6c5a21467b1b6cb7f1dfe64e2))

## [@mondarth/fvtt-package-catalogue-v0.22.2](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.22.1...@mondarth/fvtt-package-catalogue-v0.22.2) (2026-12-05)

### Bug Fixes

* **catalogue:** plan for a build of Foundry VTT that is not stable ([25ae6c8](https://github.com/Mondarth/fvtt-package-catalogue/commit/25ae6c826636cfd351c7b53fb205bd9aac160ca4))

### Build System

* **deps-dev:** Bump postgres from 4.1.1 to 4.2.0 in the database group ([5dac961](https://github.com/Mondarth/fvtt-package-catalogue/commit/5dac96194b828d2b9024d4bc001c631506dce36c))
* **deps-dev:** Bump the svelte group with 2 updates ([0f6cf47](https://github.com/Mondarth/fvtt-package-catalogue/commit/0f6cf47c627fd81194a2c7f274e9415d84ec2471))
* **deps-dev:** Bump vite from 8.4.0 to 8.4.1 in the vite group ([a7fe60d](https://github.com/Mondarth/fvtt-package-catalogue/commit/a7fe60d5d3bcda3027f0f41b0bfd58211c4b7877))

## [@mondarth/fvtt-package-catalogue-v0.22.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.22.0...@mondarth/fvtt-package-catalogue-v0.22.1) (2026-12-05)

### Bug Fixes

* **catalogue:** say why a newer version is out, not that it is pinned ([4d9c287](https://github.com/Mondarth/fvtt-package-catalogue/commit/4d9c2871ae961eb9b751fd322f990180c8927eab))

### Build System

* **deps:** take resolver 0.11.7, and its wording for the catalogue's ([6363de8](https://github.com/Mondarth/fvtt-package-catalogue/commit/6363de84cd84eb331e10275a31d55ea9205b7252)), closes [ulenarofmondarth/pdt#169](https://github.com/ulenarofmondarth/pdt/pull/169) [#239](https://github.com/Mondarth/fvtt-package-catalogue/issues/239)

## [@mondarth/fvtt-package-catalogue-v0.22.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.21.0...@mondarth/fvtt-package-catalogue-v0.22.0) (2026-12-05)

### Features

* **accounts:** delete a profile's catalogue data with it ([f2f1155](https://github.com/Mondarth/fvtt-package-catalogue/commit/f2f115580687556d9889ee1801a5aa9be97ff0e7)), closes [#231](https://github.com/Mondarth/fvtt-package-catalogue/issues/231)
* **catalogue:** add an internal API to delete a user's data ([bf36c23](https://github.com/Mondarth/fvtt-package-catalogue/commit/bf36c23be6b79c3798390742edd871dab9dbdd1e))
* **catalogue:** forget the data of users deleted before [#232](https://github.com/Mondarth/fvtt-package-catalogue/issues/232) ([7e0fefe](https://github.com/Mondarth/fvtt-package-catalogue/commit/7e0fefe1508185e536a861793c782aaf89d606f2))

## [@mondarth/fvtt-package-catalogue-v0.21.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.20.1...@mondarth/fvtt-package-catalogue-v0.21.0) (2026-12-04)

### Features

* **catalogue:** give each package's stars in the API's listing ([49b94c4](https://github.com/Mondarth/fvtt-package-catalogue/commit/49b94c4b0326086466f3adb38e83a32e61e2c3aa))
* **catalogue:** let subscribers keep favourite packages ([79ccdaa](https://github.com/Mondarth/fvtt-package-catalogue/commit/79ccdaaef3588d8308ca33a64efd60c3db5030bb))
* **catalogue:** let users star packages, and order the search by stars ([aa33438](https://github.com/Mondarth/fvtt-package-catalogue/commit/aa33438d0cbd1a96db2817ef514a3532fc64b418))

### Bug Fixes

* **catalogue:** keep the user's own star in counts and in the order ([1ec59c5](https://github.com/Mondarth/fvtt-package-catalogue/commit/1ec59c5180fb6541c76b461745d364194684598a))
* **catalogue:** search again when the filters are applied unchanged ([c6e3763](https://github.com/Mondarth/fvtt-package-catalogue/commit/c6e3763aa4e1c2c406f64f0dd9140ebc3a3f3b1f))

## [@mondarth/fvtt-package-catalogue-v0.20.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.20.0...@mondarth/fvtt-package-catalogue-v0.20.1) (2026-12-03)

### Performance Improvements

* **catalogue:** make plans on threads of their own ([98c30c5](https://github.com/Mondarth/fvtt-package-catalogue/commit/98c30c54a4335e989dcbdef25d45f114695bca3d))
* **catalogue:** name a plan's packages without the browse index ([4f714be](https://github.com/Mondarth/fvtt-package-catalogue/commit/4f714be76eb1b5c9ce431ac2558d008c743e80cd))

### Build System

* **deps:** move to @mondarth/fvtt-resolver 0.11.6 ([d677dbc](https://github.com/Mondarth/fvtt-package-catalogue/commit/d677dbc62b8a4ee36003ee50e87ed2461720e128))

## [@mondarth/fvtt-package-catalogue-v0.20.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.19.0...@mondarth/fvtt-package-catalogue-v0.20.0) (2026-12-03)

### Features

* **catalogue:** let admins set package visibility, audited ([becb831](https://github.com/Mondarth/fvtt-package-catalogue/commit/becb83113009438581b524f2a0f9134e8c5c0ca2))
* **catalogue:** list public packages Foundry VTT's listing lacks ([7789dda](https://github.com/Mondarth/fvtt-package-catalogue/commit/7789dda5d2f3f11983dc54e7651b5cf61285e917))

### Bug Fixes

* **catalogue:** give the Storybook its own $app/paths ([7d21c07](https://github.com/Mondarth/fvtt-package-catalogue/commit/7d21c076f2c337582ba387e417d4c30f928da59f))
* **catalogue:** serve the admin packages page in the running app ([659c257](https://github.com/Mondarth/fvtt-package-catalogue/commit/659c25780928a045c3d51bcb358c2bf0ef9eb96a))

### Build System

* **deps-dev:** Bump vite from 8.3.8 to 8.4.0 in the vite group ([f4ea9b8](https://github.com/Mondarth/fvtt-package-catalogue/commit/f4ea9b889bed302ce9b15e93e8c87b9a964da70b))

## [@mondarth/fvtt-package-catalogue-v0.19.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.18.0...@mondarth/fvtt-package-catalogue-v0.19.0) (2026-11-30)

### Features

* **catalogue:** make the flask a callout, as the warning mark is ([8e6ca23](https://github.com/Mondarth/fvtt-package-catalogue/commit/8e6ca233082b6c55182d0304d1ddd6930a874890))
* **catalogue:** mark a planned version not on Foundry's listing ([c489951](https://github.com/Mondarth/fvtt-package-catalogue/commit/c489951800e0b50e283af4c9768ae4328e54f169))
* **catalogue:** mark a setup's module not on Foundry's listing ([06b2d78](https://github.com/Mondarth/fvtt-package-catalogue/commit/06b2d788a9b814da35207a0babe3276968f35b4f))

### Bug Fixes

* **catalogue:** plan modules only at versions made for the system's ([120bc6c](https://github.com/Mondarth/fvtt-package-catalogue/commit/120bc6ccf0c4d9803b536d49e1814b41e7ac509c))

## [@mondarth/fvtt-package-catalogue-v0.18.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.17.0...@mondarth/fvtt-package-catalogue-v0.18.0) (2026-11-30)

### Features

* **catalogue:** browse the catalogue on its home page ([bc578ec](https://github.com/Mondarth/fvtt-package-catalogue/commit/bc578ecf6cd9915d53b449ac1feaa0d9a5034cde))
* **catalogue:** design the components the catalogue is browsed with ([65a842c](https://github.com/Mondarth/fvtt-package-catalogue/commit/65a842c9434f7f9164dcc3a4f124a50514ec10a4))
* **catalogue:** filter by package type, and by Foundry VTT build ([717b194](https://github.com/Mondarth/fvtt-package-catalogue/commit/717b194c32bc60c410100f757f9b1370822b0303))
* **catalogue:** keep subscribers' projects and their hypotheticals ([4ae669b](https://github.com/Mondarth/fvtt-package-catalogue/commit/4ae669b6acf664b9580c475e3b3314c8cdb0be7d))
* **catalogue:** keep the filters' Apply button in sight ([ccf6f6d](https://github.com/Mondarth/fvtt-package-catalogue/commit/ccf6f6de38f27040141672e7f2c77434255f04a6))
* **catalogue:** let the visitor match any or all of the chosen tags ([dec0c4c](https://github.com/Mondarth/fvtt-package-catalogue/commit/dec0c4c850fc2f07b91afb7e4cad722cf08cce73))
* **catalogue:** make a hypothetical its base and what it pins ([bd6f92a](https://github.com/Mondarth/fvtt-package-catalogue/commit/bd6f92a3b5b416a91420f995e8928477d5a04cf9))
* **catalogue:** open, set up and keep projects from the home page ([60c40e1](https://github.com/Mondarth/fvtt-package-catalogue/commit/60c40e15103c8ee9ddd5fb01d28abba0918042e4))
* **catalogue:** plan the way from a project's base to a hypothetical ([130fb7b](https://github.com/Mondarth/fvtt-package-catalogue/commit/130fb7b41bdde7b1fa9ef2d101f1a77cfb9bf97b))
* **catalogue:** restore a project's deleted hypotheticals ([087fb64](https://github.com/Mondarth/fvtt-package-catalogue/commit/087fb648db7bf55c341c6dd7db7f10e20c793e7a))
* **catalogue:** restore filters deleted in the last day ([bb09743](https://github.com/Mondarth/fvtt-package-catalogue/commit/bb09743c5492b6b1898b7b2b1b7b995bdead29e2))
* **catalogue:** save, apply, rename and delete filters ([06098f4](https://github.com/Mondarth/fvtt-package-catalogue/commit/06098f49f78669351cdea7f32fb0d1fcf2987068))
* **catalogue:** say why each version in a plan was chosen ([4bab153](https://github.com/Mondarth/fvtt-package-catalogue/commit/4bab1530f3801f170f0680f661534471343f73dc))
* **catalogue:** scroll on through the catalogue's list ([762acf7](https://github.com/Mondarth/fvtt-package-catalogue/commit/762acf78527ae625e14b505feed6626faf87ac18))
* **catalogue:** select and show what is made in the tree ([d6510f8](https://github.com/Mondarth/fvtt-package-catalogue/commit/d6510f8fc5a97c66757f4db8d276d6cae378cd29))
* **catalogue:** show the catalogue's version in the footer ([72e61d0](https://github.com/Mondarth/fvtt-package-catalogue/commit/72e61d0eac436b49c676b10cb9e0ea42f1d21c0a))
* **catalogue:** take in what a module needs, and pin a hypothetical ([3185971](https://github.com/Mondarth/fvtt-package-catalogue/commit/3185971a85d485d955e5295993862aa78b325b83))
* **catalogue:** tell visitors what signing in gives ([7fe5449](https://github.com/Mondarth/fvtt-package-catalogue/commit/7fe5449b58f1d35c7f1667af4352611e84d04bea))
* **catalogue:** warn of a plan going back, with why it must ([781887e](https://github.com/Mondarth/fvtt-package-catalogue/commit/781887ecc3615580a149668fc174ab700246b696))
* **catalogue:** warn of modules a project's game system cannot have ([bb479a0](https://github.com/Mondarth/fvtt-package-catalogue/commit/bb479a0f6e54ab02dbe00990b6eb09666b9370be))

### Bug Fixes

* **catalogue:** clear what is entered in the filters, though not applied ([7def02b](https://github.com/Mondarth/fvtt-package-catalogue/commit/7def02b4ab3c9ae0cb466446132d1fabbabba93e))
* **catalogue:** fit the workspace to the main area ([03a4dad](https://github.com/Mondarth/fvtt-package-catalogue/commit/03a4dadad96b5e3e7eb17a122d18f2381fdec662))
* **catalogue:** keep the filters' buttons from covering the last ones ([a573a23](https://github.com/Mondarth/fvtt-package-catalogue/commit/a573a23ef28c989381698f787069a06e51a0e585))
* **catalogue:** open the restore dialog's stories from a button ([77f7767](https://github.com/Mondarth/fvtt-package-catalogue/commit/77f77676c1a3153d7044f241b0764f99242d2deb))
* **catalogue:** sort titles from their first letter or digit ([ef79669](https://github.com/Mondarth/fvtt-package-catalogue/commit/ef7966997d222462388b6c1c4f7c9c6bda94fec0))

### Build System

* **deps-dev:** Bump @types/node from 24.19.2 to 24.19.4 ([81019fd](https://github.com/Mondarth/fvtt-package-catalogue/commit/81019fd5f29e7e9f9fa1282631b856207b5b738c))
* **repo:** take Dependabot's updates, with what each needs ([f78f446](https://github.com/Mondarth/fvtt-package-catalogue/commit/f78f44660c64a1e19c64940aafebc26ab1753599)), closes [#166](https://github.com/Mondarth/fvtt-package-catalogue/issues/166) [#167](https://github.com/Mondarth/fvtt-package-catalogue/issues/167) [#168](https://github.com/Mondarth/fvtt-package-catalogue/issues/168) [#169](https://github.com/Mondarth/fvtt-package-catalogue/issues/169) [#172](https://github.com/Mondarth/fvtt-package-catalogue/issues/172)

## [@mondarth/fvtt-package-catalogue-v0.17.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.16.0...@mondarth/fvtt-package-catalogue-v0.17.0) (2026-11-28)

### Features

* **accounts:** answer what a user may use of each service ([40dde58](https://github.com/Mondarth/fvtt-package-catalogue/commit/40dde580cf8bb2ffef16397e2bf04ebb37f94ca4))

### Build System

* **deps-dev:** Bump the svelte group across 1 directory with 6 updates ([eea26ee](https://github.com/Mondarth/fvtt-package-catalogue/commit/eea26eed460fe4c9d2c83ed6310923c88ff96836))
* **deps-dev:** Bump the vite group across 1 directory with 4 updates ([f46c87b](https://github.com/Mondarth/fvtt-package-catalogue/commit/f46c87b3b9f7db7aeb242fc854dead887f234215))

## [@mondarth/fvtt-package-catalogue-v0.16.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.15.0...@mondarth/fvtt-package-catalogue-v0.16.0) (2026-11-27)

### Features

* **catalogue:** keep the developers' page at a readable width ([f8efb1f](https://github.com/Mondarth/fvtt-package-catalogue/commit/f8efb1fe720126d0ef6661b5fd9de7e7dac3292c))
* **catalogue:** link the Terms and privacy from the footer ([cd9f1e5](https://github.com/Mondarth/fvtt-package-catalogue/commit/cd9f1e53fc99666952858c2b4e20dba768e99a56))

## [@mondarth/fvtt-package-catalogue-v0.15.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.14.0...@mondarth/fvtt-package-catalogue-v0.15.0) (2026-11-26)

### Features

* **catalogue:** name the site beside the logo ([9bf7bb3](https://github.com/Mondarth/fvtt-package-catalogue/commit/9bf7bb3f4ffe2f046703b021e92844f27b6937db))
* **catalogue:** say the way back on the profile menu's links ([acb0311](https://github.com/Mondarth/fvtt-package-catalogue/commit/acb0311b6ea865e3c3884157d9cee4e91a6cbedc))
* **catalogue:** sign in from the bar, and out through the accounts ([eeea7d0](https://github.com/Mondarth/fvtt-package-catalogue/commit/eeea7d0bd3a82851bcd19147fdf7dd7da9199b0e))

## [@mondarth/fvtt-package-catalogue-v0.14.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.13.0...@mondarth/fvtt-package-catalogue-v0.14.0) (2026-11-26)

### Features

* **catalogue:** frame the pages with the shared shell, in the tokens ([b5b9f4e](https://github.com/Mondarth/fvtt-package-catalogue/commit/b5b9f4ecc45f8620a1e465d30ef9437880d48077))

## [@mondarth/fvtt-package-catalogue-v0.13.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.12.0...@mondarth/fvtt-package-catalogue-v0.13.0) (2026-11-25)

### Features

* **accounts:** publish the Terms and Conditions at /terms ([4049a6c](https://github.com/Mondarth/fvtt-package-catalogue/commit/4049a6c12b68898bafe3e0d47f9542d35010e00e))
* **catalogue:** mark the pages as the catalogue's site ([1e20335](https://github.com/Mondarth/fvtt-package-catalogue/commit/1e203350ea0b040ee49b3d0d0db52d0aa92e31af))
* **catalogue:** show the catalogue's logo in the header ([44356e4](https://github.com/Mondarth/fvtt-package-catalogue/commit/44356e45cd8845be4b2469e0c229b2fac3d06c4d))
* **catalogue:** use favicons of the catalogue's new logo ([2f544d2](https://github.com/Mondarth/fvtt-package-catalogue/commit/2f544d2b283ab5e661e011cf6880c1a729fdbb5e))
* **design-tokens:** add Mondarth's logos as SVG, and their favicons ([ca4a920](https://github.com/Mondarth/fvtt-package-catalogue/commit/ca4a92035603c307e04afc77beb5dd5e68fe3db7))

## [@mondarth/fvtt-package-catalogue-v0.12.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.11.0...@mondarth/fvtt-package-catalogue-v0.12.0) (2026-11-24)

### Features

* **accounts:** move signing in, profiles and payments to the accounts ([4052244](https://github.com/Mondarth/fvtt-package-catalogue/commit/405224409398b6d5a2e6b242f27031748b6e3a39))
* **accounts:** serve the accounts' internal API, and a client of it ([8d30e37](https://github.com/Mondarth/fvtt-package-catalogue/commit/8d30e37a1211f95537abeb399ff20f4276e50f55))

## [@mondarth/fvtt-package-catalogue-v0.11.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.10.1...@mondarth/fvtt-package-catalogue-v0.11.0) (2026-11-21)

### Features

* **catalogue:** subscribe Patreon patrons, by a check of their pledge ([947a5f5](https://github.com/Mondarth/fvtt-package-catalogue/commit/947a5f5fcfa946552b39840731538fe10ac5b556))

### Bug Fixes

* **catalogue:** give FA Nexus's versions their own manifests ([4d3f6b1](https://github.com/Mondarth/fvtt-package-catalogue/commit/4d3f6b177cfe3bbe55b62e533399d57612bc574a))

## [@mondarth/fvtt-package-catalogue-v0.10.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.10.0...@mondarth/fvtt-package-catalogue-v0.10.1) (2026-11-17)

### Bug Fixes

* **catalogue:** let a device ask for codes and its token from any origin ([6b9b42c](https://github.com/Mondarth/fvtt-package-catalogue/commit/6b9b42c2af2770af1124ede15a3813531ae4c2d6))

## [@mondarth/fvtt-package-catalogue-v0.10.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.9.0...@mondarth/fvtt-package-catalogue-v0.10.0) (2026-11-17)

### Features

* **catalogue:** add subscriptions, granted by admins, and offers ([3f1ba4a](https://github.com/Mondarth/fvtt-package-catalogue/commit/3f1ba4a1615e1e542236641d72b02bd0818f7eae))
* **catalogue:** sign a device in, and list the signed-in devices ([11ca6e6](https://github.com/Mondarth/fvtt-package-catalogue/commit/11ca6e62e15555e9c6bd336f03206096d975426b))
* **catalogue:** take users' tokens on the API, and limit module keys ([5bcf1b2](https://github.com/Mondarth/fvtt-package-catalogue/commit/5bcf1b24d94d2eb1e501ba7ab317a27f7b4611e4))

### Bug Fixes

* **catalogue:** limit a module's key to lookups, what EMMA's calls ([2e94896](https://github.com/Mondarth/fvtt-package-catalogue/commit/2e948969e8b619b12d11877b83fd180878b6e971))
* **catalogue:** list and end sessions however long ago one began ([965eb3e](https://github.com/Mondarth/fvtt-package-catalogue/commit/965eb3e426a9c8ab6ad93e64bb226501bcb03640))
* **catalogue:** show a form's problem beside it, and limit its fields ([254e7b9](https://github.com/Mondarth/fvtt-package-catalogue/commit/254e7b9d758e014104eef016f94fc51f9918388b))

## [@mondarth/fvtt-package-catalogue-v0.9.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.8.1...@mondarth/fvtt-package-catalogue-v0.9.0) (2026-11-16)

### Features

* **catalogue:** add admins, viewing as a user, and an audit log ([6609570](https://github.com/Mondarth/fvtt-package-catalogue/commit/6609570f862aca8cb85ddc8a0dab10aa4637eedd))

### Bug Fixes

* **catalogue:** tell a banned user why, and show the admin rows' text ([e496d2f](https://github.com/Mondarth/fvtt-package-catalogue/commit/e496d2fc06fcad1ca85cb69a3e3008a91700c9df))

### Build System

* **deps-dev:** Bump @inlang/paraglide-js from 3.1.0 to 3.2.2 ([f5cf19b](https://github.com/Mondarth/fvtt-package-catalogue/commit/f5cf19b87d9f78496740a74291aff7c6f6df37b3))
* **deps-dev:** Bump the database group across 1 directory with 2 updates ([53d3f30](https://github.com/Mondarth/fvtt-package-catalogue/commit/53d3f30fda2c87c61a3962b11cb306e1dac60cb9))
* **deps-dev:** Bump the svelte group with 3 updates ([29b8da6](https://github.com/Mondarth/fvtt-package-catalogue/commit/29b8da612f0da81fd24076630bec7160209645c3))
* **deps-dev:** Bump vite ([4ba505f](https://github.com/Mondarth/fvtt-package-catalogue/commit/4ba505f992f65aaa25be169985075acc9413f9bc))

## [@mondarth/fvtt-package-catalogue-v0.8.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.8.0...@mondarth/fvtt-package-catalogue-v0.8.1) (2026-11-15)

### Bug Fixes

* **catalogue:** confirm an override's manifest URL before offering it ([3a359ea](https://github.com/Mondarth/fvtt-package-catalogue/commit/3a359ea555f13459b541dfd7bf4d626c3409d3b8))

## [@mondarth/fvtt-package-catalogue-v0.8.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.7.2...@mondarth/fvtt-package-catalogue-v0.8.0) (2026-11-14)

### Features

* **catalogue:** draw the logo and icons as SVG, in the site's orange ([88fad41](https://github.com/Mondarth/fvtt-package-catalogue/commit/88fad41e71fc2db922fcb0faf701d4090bd6c082)), closes [#8a3b12](https://github.com/Mondarth/fvtt-package-catalogue/issues/8a3b12)
* **catalogue:** show the catalogue's logo, and give the site its icons ([d848fa1](https://github.com/Mondarth/fvtt-package-catalogue/commit/d848fa137aad7013a7eb3575ade011c8c07959ef))
* **catalogue:** sign in on the dev server as one of a few dev users ([cdf8dfc](https://github.com/Mondarth/fvtt-package-catalogue/commit/cdf8dfcab18aa5cc9017ecc703930b41064447d7))
* **catalogue:** sign in to the website, with a profile and nickname ([d968abc](https://github.com/Mondarth/fvtt-package-catalogue/commit/d968abc5d253210a943c53a1d226c5044d3f7797))
* **catalogue:** sign in with Google, Discord or Patreon ([c4c38a6](https://github.com/Mondarth/fvtt-package-catalogue/commit/c4c38a62f86ebf9b6154271435f7055c2b289e82))

### Bug Fixes

* **catalogue:** check the own manifest of the newest release by version ([42ae8cf](https://github.com/Mondarth/fvtt-package-catalogue/commit/42ae8cfccdb4d33216e41d9388647f4dc58f2135))
* **catalogue:** list a package's releases despite a repository gone ([718d42a](https://github.com/Mondarth/fvtt-package-catalogue/commit/718d42a66df74d8770f9a97ed9cd4ff250679052))

## [@mondarth/fvtt-package-catalogue-v0.7.2](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.7.1...@mondarth/fvtt-package-catalogue-v0.7.2) (2026-11-07)

### Bug Fixes

* **catalogue:** give a package's title from its own manifest ([efab8a4](https://github.com/Mondarth/fvtt-package-catalogue/commit/efab8a4e2b8b4480a11564f58af94ca17fafb7f1))

## [@mondarth/fvtt-package-catalogue-v0.7.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.7.0...@mondarth/fvtt-package-catalogue-v0.7.1) (2026-11-07)

### Bug Fixes

* **catalogue:** crawl again a package held with nothing when asked for ([c29006c](https://github.com/Mondarth/fvtt-package-catalogue/commit/c29006c6abb93d7d3f2d0a4340cc306534b96a0c))

### Build System

* **deps-dev:** Bump @electric-sql/pglite ([dd3e740](https://github.com/Mondarth/fvtt-package-catalogue/commit/dd3e740599cc854e60383c831e0f4b9aed223b1b))
* **deps-dev:** Bump @inlang/paraglide-js from 2.29.3 to 3.1.0 ([3903712](https://github.com/Mondarth/fvtt-package-catalogue/commit/3903712a80281531d4679d58814510431bf3ed75))
* **deps-dev:** Bump svelte-check ([9136113](https://github.com/Mondarth/fvtt-package-catalogue/commit/913611370d3f33308251b428cd561a2c15af8ff2))
* **deps-dev:** Bump the vite group across 1 directory with 2 updates ([912b109](https://github.com/Mondarth/fvtt-package-catalogue/commit/912b1099b175ac89ef4599f4183660e5094c8311))

## [@mondarth/fvtt-package-catalogue-v0.7.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.6.4...@mondarth/fvtt-package-catalogue-v0.7.0) (2026-11-07)

### Features

* **catalogue:** retire version 1 of the API ([ee12fdc](https://github.com/Mondarth/fvtt-package-catalogue/commit/ee12fdc5ba6728bb887453300a6423e933978e8e))
* **contract:** retire version 1 of the API ([96fcd28](https://github.com/Mondarth/fvtt-package-catalogue/commit/96fcd28f7ed0da3beb38ed101b7acccf2f0733aa))

### Bug Fixes

* **worker:** crawl archived packages, as manifests still give them ([28d0ad0](https://github.com/Mondarth/fvtt-package-catalogue/commit/28d0ad05eda636d15e247c2a11da3c28732e304b))

## [@mondarth/fvtt-package-catalogue-v0.6.4](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.6.3...@mondarth/fvtt-package-catalogue-v0.6.4) (2026-11-06)

### Bug Fixes

* **catalogue:** load versions written with fewer zeros, or IDs cased ([35e9460](https://github.com/Mondarth/fvtt-package-catalogue/commit/35e94602533c62d5d33511ce4150af2f7bb5e388))
* **worker:** crawl again soon what could not be fetched for a while ([e2dafc2](https://github.com/Mondarth/fvtt-package-catalogue/commit/e2dafc2248cb72dc82889dfa74edd092d9c513cd))

## [@mondarth/fvtt-package-catalogue-v0.6.3](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.6.2...@mondarth/fvtt-package-catalogue-v0.6.3) (2026-11-06)

### Bug Fixes

* **catalogue:** take no other package's tags from a shared repository ([05fb87e](https://github.com/Mondarth/fvtt-package-catalogue/commit/05fb87e08927688e60a1fc7d689dc620bccc903b))

## [@mondarth/fvtt-package-catalogue-v0.6.2](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.6.1...@mondarth/fvtt-package-catalogue-v0.6.2) (2026-11-06)

### Bug Fixes

* **catalogue:** leave out versions guessed from tags that never load ([bfbefc6](https://github.com/Mondarth/fvtt-package-catalogue/commit/bfbefc61e9a69cefd4e32d2fd9be18b80ff9b44b))

## [@mondarth/fvtt-package-catalogue-v0.6.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.6.0...@mondarth/fvtt-package-catalogue-v0.6.1) (2026-11-05)

### Bug Fixes

* **worker:** compare with the index only once its copy holds it ([e8f7074](https://github.com/Mondarth/fvtt-package-catalogue/commit/e8f70749f35cb8f9ba0ba24582adcaf8b1ecd278))

## [@mondarth/fvtt-package-catalogue-v0.6.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.5.3...@mondarth/fvtt-package-catalogue-v0.6.0) (2026-11-05)

### Features

* **catalogue:** answer version 2 lookups ([418e079](https://github.com/Mondarth/fvtt-package-catalogue/commit/418e0795f70786eb86e06c0365f817ea3cec2bb3))
* **catalogue:** give the listing and builds, revalidated by ETag ([e472730](https://github.com/Mondarth/fvtt-package-catalogue/commit/e472730d9314763614a76a5a1f54d12ea6733c58))
* **catalogue:** keep a copy of Foundry VTT's package index ([00f7a75](https://github.com/Mondarth/fvtt-package-catalogue/commit/00f7a75e82916c5f6218013771d3adb08ab06ca0))
* **catalogue:** read manifest URLs users give, refusing private ones ([d2c301c](https://github.com/Mondarth/fvtt-package-catalogue/commit/d2c301ccb3d6bbc5a1270370b5f460828bc891c8))
* **catalogue:** recheck packages' own manifests when asked ([070b024](https://github.com/Mondarth/fvtt-package-catalogue/commit/070b024a362069cfcbbadf968f1ed4461bb83d19))
* **worker:** check own manifests hourly and keep what they gave ([6a19078](https://github.com/Mondarth/fvtt-package-catalogue/commit/6a19078c7bf0461ebb313dd21c5e509b695cdfbb))
* **worker:** compare the catalogue with the index daily ([eb9a46d](https://github.com/Mondarth/fvtt-package-catalogue/commit/eb9a46d95291daee0ac7882fe266bd5a7bf40706))
* **worker:** crawl several packages at once, limited per host ([2d1a175](https://github.com/Mondarth/fvtt-package-catalogue/commit/2d1a1751f548b16d750bfd4ba3e0614e630a51a8))
* **worker:** warm the catalogue with every package the index lists ([918b225](https://github.com/Mondarth/fvtt-package-catalogue/commit/918b2257f90dfb41fb398d7cf8266411d94704e1))

### Bug Fixes

* **worker:** bound the worker's cache of what it fetched ([4df6aa0](https://github.com/Mondarth/fvtt-package-catalogue/commit/4df6aa08f9e6c0e115c3075d2756fcf6680b8c71))

## [@mondarth/fvtt-package-catalogue-v0.5.3](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.5.2...@mondarth/fvtt-package-catalogue-v0.5.3) (2026-11-05)

### Bug Fixes

* **catalogue:** read the index's last_updated as a time ([77a61de](https://github.com/Mondarth/fvtt-package-catalogue/commit/77a61ded065699abfc121db17591f17142334b2c))

### Build System

* **deps-dev:** Bump @electric-sql/pglite ([ed1274f](https://github.com/Mondarth/fvtt-package-catalogue/commit/ed1274fc4a975221290521f2db2647c548b60cd0))
* **deps-dev:** Bump @inlang/paraglide-js from 2.29.1 to 2.29.3 ([2d99a5a](https://github.com/Mondarth/fvtt-package-catalogue/commit/2d99a5a80933ef4f3b94e90fad4856ba4cd8fbb4))
* **deps-dev:** Bump the database group across 1 directory with 2 updates ([6133ecd](https://github.com/Mondarth/fvtt-package-catalogue/commit/6133ecd78c40df96c66dfb97eede4e1d15cf93ca))
* **deps-dev:** Bump the svelte group across 1 directory with 3 updates ([4b054db](https://github.com/Mondarth/fvtt-package-catalogue/commit/4b054dbd562a24db1e89e99cec350f02e1f790bc))

## [@mondarth/fvtt-package-catalogue-v0.5.2](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.5.1...@mondarth/fvtt-package-catalogue-v0.5.2) (2026-11-03)

### Bug Fixes

* **worker:** hold the version a package's own manifest gives now ([d0c3609](https://github.com/Mondarth/fvtt-package-catalogue/commit/d0c360979fb7133bb97a4a08acd3e5bc0e29eb98))
* **worker:** skip a manifest naming its version as a package's own ([86aa0f5](https://github.com/Mondarth/fvtt-package-catalogue/commit/86aa0f51befa6cc84ecc06b30270aa332c0610c0))

## [@mondarth/fvtt-package-catalogue-v0.5.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.5.0...@mondarth/fvtt-package-catalogue-v0.5.1) (2026-11-02)

### Bug Fixes

* **worker:** remove a release held that is gone and was never loaded ([7b3be90](https://github.com/Mondarth/fvtt-package-catalogue/commit/7b3be905b6b06f9e237d616f2bdade40ef3d2a13))

### Build System

* **deps:** bump @mondarth/fvtt-resolver to 0.9.1 ([74cc538](https://github.com/Mondarth/fvtt-package-catalogue/commit/74cc53819f66a894f331e09a3ab871b34f9d899e))

## [@mondarth/fvtt-package-catalogue-v0.5.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.4.1...@mondarth/fvtt-package-catalogue-v0.5.0) (2026-11-01)

### Features

* **worker:** add a recrawl command that queues every package held ([1da1cb0](https://github.com/Mondarth/fvtt-package-catalogue/commit/1da1cb01d4bf28bb1bba74823b3acc348a407f9b))

### Bug Fixes

* **catalogue:** give a release held the manifest URL it lacked ([b685bfb](https://github.com/Mondarth/fvtt-package-catalogue/commit/b685bfb738ca9c9ee52a8af20b864f9b22ad9752))

## [@mondarth/fvtt-package-catalogue-v0.4.1](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.4.0...@mondarth/fvtt-package-catalogue-v0.4.1) (2026-11-01)

### Build System

* **deps:** bump @mondarth/fvtt-resolver to 0.9.0 ([0c587a9](https://github.com/Mondarth/fvtt-package-catalogue/commit/0c587a97dc7522bb4690bb0ca328aebcae2f8105))

## [@mondarth/fvtt-package-catalogue-v0.4.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.3.0...@mondarth/fvtt-package-catalogue-v0.4.0) (2026-10-27)

### Features

* **catalogue:** leave archived and gone packages uncrawled, and say so ([33b186e](https://github.com/Mondarth/fvtt-package-catalogue/commit/33b186e186263e061cd5b25265032cd5a96e8b80))
* **catalogue:** read package overrides for sources that mislead it ([1e3fb5c](https://github.com/Mondarth/fvtt-package-catalogue/commit/1e3fb5c12429b3cccb269788a507377af02c32eb))

## [@mondarth/fvtt-package-catalogue-v0.3.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.2.0...@mondarth/fvtt-package-catalogue-v0.3.0) (2026-10-26)

### Features

* **catalogue:** keep releases newer than the listing, marked unlisted ([6e1e476](https://github.com/Mondarth/fvtt-package-catalogue/commit/6e1e476013e688780c09b5bb95dc0f655cd6bd79))

## [@mondarth/fvtt-package-catalogue-v0.2.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.1.0...@mondarth/fvtt-package-catalogue-v0.2.0) (2026-10-24)

### Features

* **catalogue:** crawl again the packages that changed ([d07bc8e](https://github.com/Mondarth/fvtt-package-catalogue/commit/d07bc8e44feb9164655146b9e44e16b40b706003))
* **catalogue:** crawl the queue and keep core builds with the worker ([bbad719](https://github.com/Mondarth/fvtt-package-catalogue/commit/bbad7198fb471028a5826223d714c3baa9d7409f))
* **catalogue:** serve the universe of a set of packages ([aa630cf](https://github.com/Mondarth/fvtt-package-catalogue/commit/aa630cf230b065f00325802cd1895ff86d88b102))

## [@mondarth/fvtt-package-catalogue-v0.1.0](https://github.com/Mondarth/fvtt-package-catalogue/compare/@mondarth/fvtt-package-catalogue-v0.0.0...@mondarth/fvtt-package-catalogue-v0.1.0) (2026-10-24)

### Features

* **catalogue:** serve releases and status from postgresql ([fdc4822](https://github.com/Mondarth/fvtt-package-catalogue/commit/fdc482204d62dcf6e90256d1cad9b9a6e61beb3a))

### Bug Fixes

* **catalogue:** add the releases endpoint the ignore rules kept out ([6790e51](https://github.com/Mondarth/fvtt-package-catalogue/commit/6790e516c613d789184632e1dbe680bcd2ba1bea))
* **catalogue:** compare api keys without hashing them ([be5b1ea](https://github.com/Mondarth/fvtt-package-catalogue/commit/be5b1ea0e5aca3c2b6b8d66b56e145e6ae411231))
