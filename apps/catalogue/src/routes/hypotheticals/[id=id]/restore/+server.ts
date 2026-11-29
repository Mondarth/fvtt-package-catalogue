import { projectEditor } from '#lib/server/projects.js';
import { restorableSince } from '#lib/server/undo-window.js';

import type { RequestHandler } from './$types';

/** Restores a hypothetical of one of the subscriber's projects, deleted in the last day. */
export const POST: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const restored = await event.locals.store.restoreHypothetical(
    editor.id,
    event.params.id,
    restorableSince(new Date()),
  );
  return restored
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'No such hypothetical' }, { status: 404 });
};
