import { hypotheticalSetup } from '#lib/projects.js';
import { planHypothetical } from '#lib/server/plan.js';
import { PlanFailed } from '#lib/server/plan-pool.js';
import { projectEditor } from '#lib/server/projects.js';

import type { RequestHandler } from './$types';

/**
 * Plans the way from a subscriber's project's base to one of its hypotheticals, as both are kept, and keeps the plan
 * with the hypothetical, in place of the one before. The plan is made off the server's main thread (`locals.planner`);
 * one that could not be made is answered 503, and none kept.
 */
export const POST: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const { store } = event.locals;
  for (const project of await store.projects(editor.id)) {
    const hypothetical = project.hypotheticals.find(kept => kept.id === event.params.id);
    if (hypothetical === undefined) continue;
    let plan;
    try {
      plan = await planHypothetical(
        store,
        project.base,
        hypotheticalSetup(project.base, hypothetical.setup),
        new Date(),
        event.locals.planner,
      );
    } catch (error) {
      // The plan threads could not make it: none is kept, and the user may ask again.
      if (error instanceof PlanFailed) return Response.json({ error: error.message }, { status: 503 });
      throw error;
    }
    await store.updateHypothetical(editor.id, hypothetical.id, { plan });
    return Response.json(plan);
  }
  return Response.json({ error: 'No such hypothetical' }, { status: 404 });
};

/** Resets a hypothetical: its plan is gone, and what it does not pin follows its base again. */
export const DELETE: RequestHandler = async event => {
  const editor = await projectEditor(event);
  if (editor instanceof Response) return editor;
  const reset = await event.locals.store.updateHypothetical(editor.id, event.params.id, { plan: null });
  return reset
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'No such hypothetical' }, { status: 404 });
};
