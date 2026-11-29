/**
 * Projects: a subscriber's setups of Foundry VTT, planned in the catalogue. A project's **base** is a setup as it is, or
 * as it is to be: a Foundry VTT core version, a game system at a version, and modules at versions. Its **hypotheticals**
 * are setups it might become, each of which the catalogue plans the way to, from the base.
 */
import { z } from 'zod';

/** The most modules a setup may have. */
export const MOST_MODULES = 200;

/** The longest a project's or a hypothetical's name may be. */
export const LONGEST_PROJECT_NAME = 100;

/** A package's ID, as a manifest gives it. */
const PackageId = z.string().trim().min(1).max(100);

/** A version, as a manifest or Foundry VTT gives it. */
const Version = z.string().trim().min(1).max(128);

/** A setup: a Foundry VTT core version, a game system at a version, and modules at versions; any part not chosen yet. */
export const ProjectSetup = z.object({
  core: Version.nullable(),
  system: z.object({ id: PackageId, version: Version }).nullable(),
  modules: z
    .array(z.object({ id: PackageId, version: Version }))
    .max(MOST_MODULES)
    // Each module once.
    .refine(modules => new Set(modules.map(module => module.id)).size === modules.length, 'A module is listed twice'),
});
export type ProjectSetup = z.infer<typeof ProjectSetup>;

/** A setup with nothing chosen: where a new project starts. */
export const EMPTY_SETUP: ProjectSetup = { core: null, system: null, modules: [] };

/** A setup a project might become, which the catalogue plans the way to. */
export interface Hypothetical {
  readonly id: number;
  readonly name: string;
  readonly setup: ProjectSetup;
}

/** A project: its base setup, and the hypotheticals it might become, in the order made. */
export interface Project {
  readonly id: number;
  readonly name: string;
  readonly base: ProjectSetup;
  readonly hypotheticals: readonly Hypothetical[];
}

/** What a signed-in user may do with their projects: change them, as a subscriber, or only view them. */
export type ProjectAccess = 'edit' | 'view';

/** What invalidating reloads a user's projects by. */
export const PROJECTS = 'catalogue:projects';
