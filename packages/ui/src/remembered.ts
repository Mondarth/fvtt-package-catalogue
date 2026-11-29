/**
 * What a layout remembers for its viewer, such as a drawer's width: kept in the browser's local storage under a key of
 * the application's, as a convenience alone. Storage can be missing, full or blocked (a private window, cleared site
 * data), so a read gives nothing and a write is dropped, and the layout works as if nothing was kept.
 */

/** The prefix every key is kept under, apart from the applications' own. */
const PREFIX = 'mdr:';

/**
 * What was kept under a key, if it is what is wanted.
 * @param key - The application's key
 * @param valid - Whether a value read back is one to use
 * @returns The value; `undefined` if none was kept, or storage cannot be read
 */
export function recall<T>(key: string, valid: (value: unknown) => value is T): T | undefined {
  try {
    const kept = globalThis.localStorage.getItem(PREFIX + key);
    if (kept === null) return undefined;
    const value: unknown = JSON.parse(kept);
    return valid(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Keep a value under a key, if storage takes it.
 * @param key - The application's key
 * @param value - The value, as JSON
 */
export function remember(key: string, value: unknown): void {
  try {
    globalThis.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage is a convenience: the layout works without it.
  }
}

/**
 * Whether a value is a finite number.
 * @param value - The value
 * @returns `true` if it is
 */
export const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * Whether a value is `true` or `false`.
 * @param value - The value
 * @returns `true` if it is
 */
export const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
