/**
 * The signed-in user's saved filters, from the browser: saving, renaming, deleting and restoring them, by the
 * catalogue's `/saved-filters` endpoints. Each throws if the catalogue does not do it, for the page to say so.
 */
import { resolve } from '$app/paths';

import type { SavedFilter } from './browse.js';

/**
 * Asks the catalogue to do something with the saved filters.
 * @param path - Where, under `/saved-filters`
 * @param method - What
 * @param body - With what, if anything
 * @returns What it answered
 * @throws {Error} If it did not do it
 */
async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  const response = await fetch(`${resolve('/saved-filters')}${path}`, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`The catalogue answered ${String(response.status)} to ${method} ${path}`);
  return response;
}

/**
 * Saves the search and filters, as the home page's URL query, as the user's next "Saved Filter <n>".
 * @param query - The query
 * @returns The filter saved
 */
export const saveFilter = async (query: string): Promise<SavedFilter> =>
  (await (await ask('', 'POST', { query })).json()) as SavedFilter;

/**
 * Renames a saved filter.
 * @param filter - The filter
 * @param name - Its new name
 */
export async function renameFilter(filter: SavedFilter, name: string): Promise<void> {
  await ask(`/${String(filter.id)}`, 'PATCH', { name });
}

/**
 * Deletes a saved filter, which can be restored for a day.
 * @param filter - The filter
 */
export async function deleteFilter(filter: SavedFilter): Promise<void> {
  await ask(`/${String(filter.id)}`, 'DELETE');
}

/**
 * Restores a saved filter deleted: deleting it is undone.
 * @param filter - The filter
 */
export async function restoreFilter(filter: SavedFilter): Promise<void> {
  await ask(`/${String(filter.id)}/restore`, 'POST');
}
