import { m } from '#lib/paraglide/messages.js';
import { EMPTY_SETUP } from '#lib/projects.js';
import { MOST_PROJECTS, projectEditor } from '#lib/server/projects.js';
import { nextName } from '#lib/server/saved-filters.js';

import type { RequestHandler } from './$types';

/** Makes a project for the subscriber signed in, "Project <n>", with nothing chosen yet. */
export const POST: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const kept = await event.locals.store.projects(editor.id);
  if (kept.length >= MOST_PROJECTS)
    return Response.json({ error: `No more than ${String(MOST_PROJECTS)} projects are kept` }, { status: 409 });
  const name = nextName(
    kept.map(project => project.name),
    number => m.project_name({ number: String(number) }),
  );
  return Response.json(await event.locals.store.createProject(editor.id, { name, base: EMPTY_SETUP }), {
    status: 201,
  });
};
