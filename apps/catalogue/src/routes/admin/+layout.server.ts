import { error } from '@sveltejs/kit';

import { adminBy } from '#lib/server/admin.js';

import type { LayoutServerLoad } from './$types';

/** The admin pages, for admins alone: anyone else is answered as if there were none here. */
export const load: LayoutServerLoad = async event => {
  if ((await adminBy(event)) === null) error(404);
  return {};
};
