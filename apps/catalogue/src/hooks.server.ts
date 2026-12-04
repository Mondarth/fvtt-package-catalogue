import { sequence } from '@sveltejs/kit/hooks';

import { createHandleError } from '#lib/server/http/errors.js';
import { createHandle } from '#lib/server/http/handle.js';
import { handleI18n } from '#lib/server/http/i18n.js';
import { createMovedHandle } from '#lib/server/http/moved.js';
import {
  accounts,
  accountsSite,
  accountsUrl,
  apiKeys,
  apiRatePerMinute,
  fetchGiven,
  http,
  internalKeys,
  log,
  planner,
  store,
} from '#lib/server/runtime.js';

/** Request ids, logging, CORS and keys first; then what moved to the accounts, and the website's localisation. */
export const handle = sequence(
  createHandle({
    store,
    planner,
    internalKeys,
    apiKeys,
    accounts,
    ratePerMinute: apiRatePerMinute,
    log,
    http,
    fetchGiven,
  }),
  createMovedHandle({ accountsUrl, accountsSiteUrl: accountsSite }),
  handleI18n,
);

/** What is unexpected, logged: see `errors.ts`. */
export const handleError = createHandleError(log);
