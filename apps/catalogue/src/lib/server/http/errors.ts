/**
 * The website's `handleError` hook. Only what is unexpected is logged: thrown by the website's code, or code it calls.
 * SvelteKit's own errors, such as a 404, and the website's own, thrown with `error()`, are answers it means.
 */
import type { HandleServerError } from '@sveltejs/kit/hooks';
import type { Logger } from '../log.js';

/**
 * The hook, logging in the request's own log, or, for what fails before any hook gave the request one, such as a route
 * SvelteKit cannot load, in the application's.
 *
 * @param log - The application's log
 * @returns The hook
 */
export function createHandleError(log: Logger): HandleServerError {
  return ({ kind, error, event }) => {
    if (kind !== 'unknown') return;
    // Set by the first hook, which has not run for what fails before it.
    const logger = (event.locals.log as Logger | undefined) ?? log;
    logger.error('Unexpected error', { kind, error, path: event.url.pathname });
  };
}
