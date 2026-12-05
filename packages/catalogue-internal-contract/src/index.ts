/**
 * The contract of the catalogue's internal API, which Mondarth's accounts call on the deployment's own network, as the
 * catalogue calls theirs (`@mondarth/accounts-contract`): what an admin, or the accounts themselves, may do to the
 * catalogue's data of a user. Its first call deletes a user's catalogue data, as their account is deleted.
 *
 * @packageDocumentation
 */
import { z } from 'zod';

/** The version of the catalogue's internal API, which its paths carry. */
export const INTERNAL_API_VERSION = 1;

/** Where the catalogue's internal API is, under its origin. */
export const INTERNAL_API_ROOT = `/internal/v${String(INTERNAL_API_VERSION)}`;

/**
 * The header the accounts give their key to the internal API in. The API is reached on the deployment's own network
 * alone; the key says the accounts are asking, and that they may.
 */
export const INTERNAL_KEY_HEADER = 'X-Internal-Key';

/** The internal API's endpoints, each taking a POST of JSON. */
export const INTERNAL_PATHS = {
  /** Deletes a user's catalogue data: {@link deleteUserRequest}, answered by {@link deletedUserData}. */
  deleteUser: `${INTERNAL_API_ROOT}/delete-user`,
} as const;

/** A user, by their id, as the accounts give it. */
export const deleteUserRequest = z.object({ userId: z.string().min(1).max(200) });
export type DeleteUserRequest = z.infer<typeof deleteUserRequest>;

/** How much of a user's catalogue data was deleted, of each kind; none of any, for a user it had nothing of. */
export const deletedUserData = z.object({
  /** The filters they saved, deleted ones kept a while to restore among them. */
  savedFilters: z.number().int().nonnegative(),
  /** Their projects, each with its hypotheticals, deleted ones among them. */
  projects: z.number().int().nonnegative(),
  /** The stars they gave packages, which no longer count. */
  stars: z.number().int().nonnegative(),
  /** The packages they made favourites. */
  favourites: z.number().int().nonnegative(),
});
export type DeletedUserData = z.infer<typeof deletedUserData>;

/** The catalogue, as its internal API serves it. */
export interface CatalogueInternal {
  /**
   * Deletes everything the catalogue keeps of a user: their saved filters, projects and hypotheticals, stars and
   * favourites. Asked again, or of a user it has nothing of, it deletes nothing, and says so.
   *
   * @param userId - The user's id, as the accounts give it
   * @returns How much was deleted
   */
  deleteUser(userId: string): Promise<DeletedUserData>;
}

export { CATALOGUE_STORED, type CatalogueStoredItem } from './stored.js';
