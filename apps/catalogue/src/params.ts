import { defineParams } from '@sveltejs/kit/params';

/** The largest id a row can have: PostgreSQL's integers go no further. */
const LARGEST_ID = 2_147_483_647;

/** The routes' parameter matchers. */
export const params = defineParams({
  /**
   * An id of a row: a whole number from 1, no larger than the database's integers go.
   * @param param - The route's parameter
   * @returns The id, or nothing if it is none
   */
  id: (param: string) => (/^[1-9]\d{0,9}$/.test(param) && Number(param) <= LARGEST_ID ? Number(param) : undefined),
});
