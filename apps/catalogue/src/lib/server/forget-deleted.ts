/**
 * Forgetting what the catalogue keeps of users whose profiles were deleted before the accounts told it to as they went
 * (catalogue #232): each user it keeps anything of is asked of the accounts, a thousand at a time, and the data of those
 * the accounts say there are not is deleted, as `deleteUser` would have. Run once, by hand (`forget-deleted-users` in
 * the worker's commands), it only says what it would delete unless told to apply it.
 *
 * The accounts name the users missing, not those that are: an answer of none deletes nothing, so that no fault of
 * theirs can be taken for every user gone. Should they not be reached, nothing is deleted.
 */
import { MOST_USERS_ASKED } from '@mondarth/accounts-contract';

import type { Accounts } from '@mondarth/accounts-contract';
import type { DeletedUserData } from '@mondarth/catalogue-internal-contract';
import type { Logger } from './log.js';
import type { CatalogueStore } from './store/types.js';

/** What forgetting found, and, applied, deleted. */
export interface ForgottenUsers {
  /** How many users the catalogue keeps anything of. */
  readonly users: number;
  /** Those the accounts say there are not. */
  readonly missing: readonly string[];
  /** What was deleted of them, added up; none, when it was not applied. */
  readonly deleted: DeletedUserData | null;
}

/**
 * Finds the users the catalogue keeps anything of that the accounts say there are not, and, applied, deletes it.
 *
 * @param options - The catalogue, the accounts, where to log, and whether to delete
 * @returns What it found, and deleted
 */
export async function forgetDeletedUsers({
  store,
  accounts,
  log,
  apply,
}: {
  readonly store: CatalogueStore;
  readonly accounts: Pick<Accounts, 'missingUsers'>;
  readonly log: Logger;
  readonly apply: boolean;
}): Promise<ForgottenUsers> {
  const users = await store.userIdsWithData();
  const missing: string[] = [];
  for (let at = 0; at < users.length; at += MOST_USERS_ASKED)
    missing.push(...(await accounts.missingUsers(users.slice(at, at + MOST_USERS_ASKED))));
  if (!apply) return { users: users.length, missing, deleted: null };
  const deleted = { savedFilters: 0, projects: 0, stars: 0, favourites: 0 };
  for (const userId of missing) {
    const of = await store.deleteUserData(userId);
    log.info("A deleted user's catalogue data was deleted", { userId, ...of });
    deleted.savedFilters += of.savedFilters;
    deleted.projects += of.projects;
    deleted.stars += of.stars;
    deleted.favourites += of.favourites;
  }
  return { users: users.length, missing, deleted };
}
