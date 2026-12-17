/** The admin pages' limits, shared by their routes and their tests. */

/** How many users a page of the list shows. */
export const USERS_PER_PAGE = 50;

/** The longest a ban's reason may be. */
export const BAN_REASON_MAX = 200;

/** The most days a ban may be for: ten years. A ban for longer is a ban until lifted. */
export const BAN_DAYS_MAX = 3660;

/** The longest email address the forget page takes: the most an address may be. */
export const FORGET_EMAIL_MAX = 320;

/** The longest sign-in account id the forget page takes. */
export const FORGET_ACCOUNT_ID_MAX = 200;

/** The longest note an admin may give for forgetting, kept in the audit log. */
export const FORGET_NOTE_MAX = 500;
