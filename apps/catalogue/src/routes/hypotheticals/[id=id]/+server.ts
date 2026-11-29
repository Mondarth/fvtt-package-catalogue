import { z } from 'zod';

import { LONGEST_PROJECT_NAME, ProjectSetup } from '#lib/projects.js';
import { projectEditor } from '#lib/server/projects.js';

import type { RequestHandler } from './$types';

/** A hypothetical's change: its name, its setup, or both. */
const HypotheticalChange = z
  .object({ name: z.string().trim().min(1).max(LONGEST_PROJECT_NAME), setup: ProjectSetup })
  .partial()
  .refine(change => change.name !== undefined || change.setup !== undefined, 'Nothing to change');

/** Changes a hypothetical of one of the subscriber's projects: its name or its setup. */
export const PATCH: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const asked = HypotheticalChange.safeParse(await event.request.json().catch(() => null));
  if (!asked.success) return Response.json({ error: 'A name or a setup is needed' }, { status: 400 });
  const { name, setup } = asked.data;
  const changed = await event.locals.store.updateHypothetical(editor.id, event.params.id, {
    ...(name !== undefined && { name }),
    ...(setup !== undefined && { setup }),
  });
  return changed
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'No such hypothetical' }, { status: 404 });
};

/** Deletes a hypothetical of one of the subscriber's projects, which can be restored for a day. */
export const DELETE: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const deleted = await event.locals.store.deleteHypothetical(editor.id, event.params.id, new Date());
  return deleted
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'No such hypothetical' }, { status: 404 });
};
