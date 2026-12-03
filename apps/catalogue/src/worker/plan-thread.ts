/**
 * A plan thread: the server starts it (`plan-pool.ts`), off its main thread, and asks it for plans, which it makes with
 * the resolver (`planFrom`), one at a time. Built beside the worker, into build/worker/plan-thread.js.
 */
import { parentPort } from 'node:worker_threads';

import { servePlans } from '../lib/server/plan-pool.js';

if (parentPort === null) throw new Error('A plan thread is started by the server, as a worker thread');
servePlans(parentPort);
