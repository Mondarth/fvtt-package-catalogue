import { z } from 'zod';

import { m } from '#lib/paraglide/messages.js';
import { filterOwner, MOST_SAVED, nextName, savedQuery } from '#lib/server/saved-filters.js';

import type { RequestHandler } from './$types';

/** What saving a filter is given: the search and filters, as the home page's URL query. */
const SaveRequest = z.object({ query: z.string().max(2000) });

/** Saves the search and filters given, for the user signed in, as "Saved Filter <n>". */
export const POST: RequestHandler = async event => {
  const owner = await filterOwner(event);
  if (owner instanceof Response) return owner;
  const asked = SaveRequest.safeParse(await event.request.json().catch(() => null));
  if (!asked.success) return Response.json({ error: 'A query is needed' }, { status: 400 });
  const saved = await event.locals.store.savedFilters(owner.id);
  if (saved.length >= MOST_SAVED)
    return Response.json({ error: `No more than ${String(MOST_SAVED)} filters are kept` }, { status: 409 });
  const name = nextName(
    saved.map(filter => filter.name),
    number => m.saved_filter_name({ number: String(number) }),
  );
  const filter = await event.locals.store.saveFilter(owner.id, { name, query: savedQuery(asked.data.query) });
  return Response.json(filter, { status: 201 });
};
