import { m } from '#lib/paraglide/messages.js';
import { MOST_HYPOTHETICALS, projectEditor } from '#lib/server/projects.js';
import { nextName } from '#lib/server/saved-filters.js';

import type { RequestHandler } from './$types';

/** Makes a hypothetical of one of the subscriber's projects, "Hypothetical <n>", starting as the project's base. */
export const POST: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const project = (await event.locals.store.projects(editor.id)).find(kept => kept.id === event.params.id);
  if (project === undefined) return Response.json({ error: 'No such project' }, { status: 404 });
  if (project.hypotheticals.length >= MOST_HYPOTHETICALS)
    return Response.json(
      { error: `No more than ${String(MOST_HYPOTHETICALS)} hypotheticals are kept of a project` },
      { status: 409 },
    );
  const name = nextName(
    project.hypotheticals.map(hypothetical => hypothetical.name),
    number => m.hypothetical_name({ number: String(number) }),
  );
  const made = await event.locals.store.createHypothetical(editor.id, project.id, { name, setup: project.base });
  return made === undefined
    ? Response.json({ error: 'No such project' }, { status: 404 })
    : Response.json(made, { status: 201 });
};
