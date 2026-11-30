/**
 * How long a saved filter deleted can be restored: a day. Apart, with nothing to import, as the store, which the worker
 * bundles too, and the website's endpoints both read it.
 */

/** How long a filter deleted can be restored, in milliseconds. */
export const UNDO_WINDOW = 24 * 60 * 60 * 1000;

/**
 * The time from which a filter deleted can be restored.
 * @param now - The time now
 * @returns A day before it
 */
export const restorableSince = (now: Date): Date => new Date(now.getTime() - UNDO_WINDOW);
