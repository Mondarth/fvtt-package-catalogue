/**
 * Which requests are the API's, the internal API's and which the website's. The API's are checked for a key and
 * answered in the contract's shape; the internal API's, the accounts', answer for themselves; only the website's are
 * localised. One rule, so that they can never disagree about a path.
 */

/** The container's health check: neither the API (it needs no key) nor the website (it is not localised). */
export const HEALTH_PATH = '/healthz';

/** The path every version of the API is under, each at `/api/<version>`. */
export const API_ROOT = '/api';

/**
 * Whether a path is the API's, of any version, or of none: one under `/api` that no version has is the API's 404, not
 * the website's.
 *
 * @param pathname - The request's path
 * @returns Whether it is under {@link API_ROOT}
 */
export function isApiPath(pathname: string): boolean {
  return pathname === API_ROOT || pathname.startsWith(`${API_ROOT}/`);
}

/** Where the catalogue's internal API is: the accounts', on the deployment's own network, with their keys. */
export const INTERNAL_ROOT = '/internal';

/**
 * Whether a path is the internal API's, of any version, or of none: one under `/internal` that no version has is the
 * internal API's 404, not the website's.
 *
 * @param pathname - The request's path
 * @returns Whether it is under {@link INTERNAL_ROOT}
 */
export function isInternalPath(pathname: string): boolean {
  return pathname === INTERNAL_ROOT || pathname.startsWith(`${INTERNAL_ROOT}/`);
}

/**
 * The path payment providers' webhooks are under, each at `/webhooks/<provider>`: neither the API (they carry the
 * provider's signature, not a key) nor the website (no one is signed in to them, and they are not localised).
 */
export const WEBHOOKS_ROOT = '/webhooks';

/**
 * Whether a path is a webhook's.
 *
 * @param pathname - The request's path
 * @returns Whether it is under {@link WEBHOOKS_ROOT}
 */
export function isWebhookPath(pathname: string): boolean {
  return pathname.startsWith(`${WEBHOOKS_ROOT}/`);
}

/**
 * Whether a path is the website's.
 *
 * @param pathname - The request's path
 * @returns Whether it is neither the API's, the internal API's, the health check, nor a webhook's
 */
export function isSitePath(pathname: string): boolean {
  return !isApiPath(pathname) && !isInternalPath(pathname) && pathname !== HEALTH_PATH && !isWebhookPath(pathname);
}
