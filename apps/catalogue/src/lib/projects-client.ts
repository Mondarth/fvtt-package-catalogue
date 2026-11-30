/**
 * A subscriber's projects, from the browser: making, changing, deleting and restoring them and their hypotheticals,
 * by the catalogue's `/projects` and `/hypotheticals` endpoints, and a package's versions, for their setups. Each
 * throws if the catalogue does not do it, for the page to say so.
 */
import { resolve } from '$app/paths';

import type { Hypothetical, PackageVersions, Plan, Project, ProjectSetup, RequiredModule } from './projects.js';

/**
 * Asks the catalogue for something.
 * @param path - Where
 * @param method - What
 * @param body - With what, if anything
 * @returns What it answered
 * @throws {Error} If it did not do it
 */
async function ask(path: string, method: string, body?: unknown): Promise<Response> {
  const response = await fetch(path, {
    method,
    ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`The catalogue answered ${String(response.status)} to ${method} ${path}`);
  return response;
}

const projectPath = (project: Pick<Project, 'id'>) => resolve('/projects/[id=id]', { id: project.id });
const hypotheticalPath = (hypothetical: Pick<Hypothetical, 'id'>) =>
  resolve('/hypotheticals/[id=id]', { id: hypothetical.id });

/**
 * Makes a project, "Project <n>", with nothing chosen yet.
 * @returns It
 */
export const createProject = async (): Promise<Project> =>
  (await (await ask(resolve('/projects'), 'POST')).json()) as Project;

/**
 * Changes a project's name or base.
 * @param project - The project
 * @param change - What changes
 */
export async function updateProject(
  project: Pick<Project, 'id'>,
  change: { readonly name?: string; readonly base?: ProjectSetup },
): Promise<void> {
  await ask(projectPath(project), 'PATCH', change);
}

/**
 * Deletes a project, which can be restored for a day.
 * @param project - The project
 */
export async function deleteProject(project: Pick<Project, 'id'>): Promise<void> {
  await ask(projectPath(project), 'DELETE');
}

/**
 * Restores a project deleted.
 * @param project - The project
 */
export async function restoreProject(project: Pick<Project, 'id'>): Promise<void> {
  await ask(resolve('/projects/[id=id]/restore', { id: project.id }), 'POST');
}

/**
 * Makes a hypothetical of a project, "Hypothetical <n>", starting as its base.
 * @param project - The project
 * @returns It
 */
export const createHypothetical = async (project: Pick<Project, 'id'>): Promise<Hypothetical> =>
  (await (await ask(resolve('/projects/[id=id]/hypotheticals', { id: project.id }), 'POST')).json()) as Hypothetical;

/**
 * Changes a hypothetical's name or setup.
 * @param hypothetical - The hypothetical
 * @param change - What changes
 */
export async function updateHypothetical(
  hypothetical: Pick<Hypothetical, 'id'>,
  change: { readonly name?: string; readonly setup?: ProjectSetup },
): Promise<void> {
  await ask(hypotheticalPath(hypothetical), 'PATCH', change);
}

/**
 * Deletes a hypothetical, which can be restored for a day.
 * @param hypothetical - The hypothetical
 */
export async function deleteHypothetical(hypothetical: Pick<Hypothetical, 'id'>): Promise<void> {
  await ask(hypotheticalPath(hypothetical), 'DELETE');
}

/**
 * Restores a hypothetical deleted.
 * @param hypothetical - The hypothetical
 */
export async function restoreHypothetical(hypothetical: Pick<Hypothetical, 'id'>): Promise<void> {
  await ask(resolve('/hypotheticals/[id=id]/restore', { id: hypothetical.id }), 'POST');
}

/**
 * A package's title and every version the catalogue knows of it, newest first.
 * @param type - Whether it is a module or a game system
 * @param id - Its ID
 * @returns They
 */
export async function lookUpVersions(type: 'module' | 'system', id: string): Promise<PackageVersions> {
  const query = new URLSearchParams({ type, id });
  return (await (await ask(`${resolve('/browse/versions')}?${query.toString()}`, 'GET')).json()) as PackageVersions;
}

/**
 * The modules a release needs, and those they need, each at the newest version the catalogue knows that the need admits.
 * @param type - Whether it is a module or a game system
 * @param id - Its ID
 * @param version - Which version
 * @returns They
 */
export async function requiredModules(
  type: 'module' | 'system',
  id: string,
  version: string,
): Promise<RequiredModule[]> {
  const query = new URLSearchParams({ type, id, version });
  return (await (await ask(`${resolve('/browse/requires')}?${query.toString()}`, 'GET')).json()) as RequiredModule[];
}

/**
 * Plans the way from a project's base to one of its hypotheticals, as both are kept, and keeps the plan.
 * @param hypothetical - The hypothetical
 * @returns The plan
 */
export async function planHypothetical(hypothetical: Pick<Hypothetical, 'id'>): Promise<Plan> {
  return (await (await ask(resolve('/hypotheticals/[id=id]/plan', { id: hypothetical.id }), 'POST')).json()) as Plan;
}

/**
 * Resets a hypothetical: its plan is gone.
 * @param hypothetical - The hypothetical
 */
export async function resetHypothetical(hypothetical: Pick<Hypothetical, 'id'>): Promise<void> {
  await ask(resolve('/hypotheticals/[id=id]/plan', { id: hypothetical.id }), 'DELETE');
}
