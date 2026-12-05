/**
 * What the catalogue keeps of a user, as the accounts' "What we store" page (`/privacy`) lays it out: each row, and the
 * columns of the catalogue's tables that hold it, as `table.column`. The catalogue's tests check that every column of
 * every table holding a user's data is here, so that nothing is kept of them that the page does not say; and
 * `deleteUser` deletes it all, but what the admins' record keeps of an admin.
 */

/** A row of the page's catalogue section. */
export interface CatalogueStoredItem {
  /** Names its messages, in the accounts: `privacy_catalogue_<id>_what` and `privacy_catalogue_<id>_why`. */
  readonly id: string;
  /** The columns that hold it, as `table.column`. */
  readonly columns: readonly string[];
}

export const CATALOGUE_STORED: readonly CatalogueStoredItem[] = [
  {
    id: 'saved_filters',
    columns: [
      'saved_filters.id',
      'saved_filters.user_id',
      'saved_filters.name',
      'saved_filters.query',
      'saved_filters.created_at',
      'saved_filters.deleted_at',
    ],
  },
  {
    id: 'projects',
    columns: [
      'projects.id',
      'projects.user_id',
      'projects.name',
      'projects.base',
      'projects.created_at',
      'projects.deleted_at',
    ],
  },
  {
    id: 'hypotheticals',
    columns: [
      'hypotheticals.id',
      'hypotheticals.project_ref',
      'hypotheticals.name',
      'hypotheticals.setup',
      'hypotheticals.plan',
      'hypotheticals.created_at',
      'hypotheticals.deleted_at',
    ],
  },
  {
    id: 'stars',
    columns: [
      'package_stars.user_id',
      'package_stars.type',
      'package_stars.package_id',
      'package_stars.starred_at',
    ],
  },
  {
    id: 'favourites',
    columns: [
      'package_favourites.user_id',
      'package_favourites.type',
      'package_favourites.package_id',
      'package_favourites.favourited_at',
    ],
  },
  {
    id: 'admin_audit',
    columns: [
      'admin_audit_log.id',
      'admin_audit_log.at',
      'admin_audit_log.actor_id',
      'admin_audit_log.as_user_id',
      'admin_audit_log.action',
      'admin_audit_log.subject',
      'admin_audit_log.before',
      'admin_audit_log.after',
      'admin_audit_log.note',
      'admin_audit_log.request_id',
    ],
  },
];
