import { projectEditor } from '#lib/server/projects.js';
import { restorableSince } from '#lib/server/undo-window.js';

import type { RequestHandler } from './$types';

/** Restores one of the subscriber's projects they deleted in the last day, its hypotheticals with it. */
export const POST: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const restored = await event.locals.store.restoreProject(editor.id, event.params.id, restorableSince(new Date()));
  return restored ? new Response(null, { status: 204 }) : Response.json({ error: 'No such project' }, { status: 404 });
};
