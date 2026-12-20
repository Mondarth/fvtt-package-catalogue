# The catalogue's image: the SvelteKit server (`node build/index.js`, the default) and the worker
# (`node build/worker/main.js <command>`). Built from the sources, so the image and the release come from one commit.
#
# Everything the processes use is bundled into build/, so the image holds no node_modules.

# The build runs on the builder's own platform: what it makes is JavaScript, the same for every platform, so an arm64
# image's build is not emulated, which is slow and can stall.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm, the version package.json's packageManager names, installed with npm (Node.js no longer ships corepack).
RUN npm install --global "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1]")"
COPY packages/catalogue-contract/package.json packages/catalogue-contract/
COPY packages/accounts-contract/package.json packages/accounts-contract/
COPY packages/catalogue-internal-contract/package.json packages/catalogue-internal-contract/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/ui/package.json packages/ui/
COPY apps/catalogue/package.json apps/catalogue/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/catalogue-contract packages/catalogue-contract
COPY packages/accounts-contract packages/accounts-contract
COPY packages/catalogue-internal-contract packages/catalogue-internal-contract
COPY packages/design-tokens packages/design-tokens
COPY packages/ui packages/ui
COPY apps/catalogue apps/catalogue
# The install ran no scripts, so the design tokens' CSS, which the theme imports, is built here.
RUN pnpm --filter @mondarth/design-tokens build
# SvelteKit validates the environment when it analyses the build as well as when the server starts. These placeholders
# satisfy the build; the server reads, and validates, the real values when it starts.
RUN DATABASE_URL=postgres://build:build@localhost:5432/build API_KEYS=build-only \
    ACCOUNTS_URL=http://build.invalid ACCOUNTS_SITE_URL=http://build.invalid \
    ACCOUNTS_KEY=build-only-placeholder-not-a-key-000000 \
    pnpm --filter @mondarth/fvtt-package-catalogue build

# The runtime's package.json, written here so that the image's own stage runs nothing, and needs no emulation.
RUN echo '{ "type": "module" }' > /repo/runtime-package.json

FROM node:26-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    MIGRATIONS_DIR=/app/drizzle \
    PACKAGE_OVERRIDES_FILE=/app/overrides.json
WORKDIR /app
# The bundles are ES modules.
COPY --from=build /repo/runtime-package.json ./package.json
COPY --from=build /repo/apps/catalogue/build ./build
COPY --from=build /repo/apps/catalogue/drizzle ./drizzle
COPY --from=build /repo/apps/catalogue/overrides.json ./overrides.json
# The image's own unprivileged user; neither process writes to the file system.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "build/index.js"]
