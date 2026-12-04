/**
 * The website's stars, from the browser: giving a package the user's star, or taking it back (`POST /stars`).
 */
import { resolve } from '$app/paths';

import type { BrowseEntry, StarAnswer } from './browse.js';

/**
 * Gives a package the user's star, or takes it back.
 *
 * @param entry - The package
 * @param starred - Whether it is to be starred
 * @returns Its stars now, and whether the user's is among them
 */
export async function setStar(entry: Pick<BrowseEntry, 'type' | 'id'>, starred: boolean): Promise<StarAnswer> {
  const response = await fetch(resolve('/stars'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: entry.type, id: entry.id, starred }),
  });
  if (!response.ok) throw new Error(`The catalogue answered ${String(response.status)} to the star`);
  return (await response.json()) as StarAnswer;
}
