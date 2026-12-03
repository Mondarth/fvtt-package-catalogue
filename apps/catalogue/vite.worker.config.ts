import { defaultServerConditions, defineConfig } from 'vite';

import { DEFINE, SOURCE } from './vite.config.js';

/**
 * Builds the worker, the process that migrates the database and keeps it up to date, and the server's plan thread, into
 * build/worker. They share the app's server code (`#lib/server`) but not SvelteKit, so they run without the HTTP
 * server. Everything is bundled, as in the app's build.
 */
export default defineConfig({
  build: {
    ssr: true,
    rolldownOptions: {
      // The worker, and the server's plan threads (`plan-pool.ts`), which share none of SvelteKit either.
      input: { main: 'src/worker/main.ts', 'plan-thread': 'src/worker/plan-thread.ts' },
      output: { entryFileNames: '[name].js' },
    },
    outDir: 'build/worker',
    emptyOutDir: true,
    target: 'node24',
    sourcemap: true,
  },
  define: DEFINE,
  ssr: { noExternal: true, resolve: { conditions: [SOURCE, ...defaultServerConditions] } },
});
