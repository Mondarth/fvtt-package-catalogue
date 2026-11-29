import { z } from 'zod';

import { LONGEST_PROJECT_NAME, ProjectSetup } from '#lib/projects.js';
import { projectEditor } from '#lib/server/projects.js';

import type { RequestHandler } from './$types';

/** A project's change: its name, its base, or both. */
const ProjectChange = z
  .object({ name: z.string().trim().min(1).max(LONGEST_PROJECT_NAME), base: ProjectSetup })
  .partial()
  .refine(change => change.name !== undefined || change.base !== undefined, 'Nothing to change');

/** Changes one of the subscriber's projects: its name or its base. */
export const PATCH: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const asked = ProjectChange.safeParse(await event.request.json().catch(() => null));
  if (!asked.success) return Response.json({ error: 'A name or a base is needed' }, { status: 400 });
  const { name, base } = asked.data;
  const changed = await event.locals.store.updateProject(editor.id, event.params.id, {
    ...(name !== undefined && { name }),
    ...(base !== undefined && { base }),
  });
  return changed ? new Response(null, { status: 204 }) : Response.json({ error: 'No such project' }, { status: 404 });
};

/** Deletes one of the subscriber's projects, its hypotheticals with it, which can be restored for a day. */
export const DELETE: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const deleted = await event.locals.store.deleteProject(editor.id, event.params.id, new Date());
  return deleted ? new Response(null, { status: 204 }) : Response.json({ error: 'No such project' }, { status: 404 });
};
