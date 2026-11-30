/**
 * Projects: a subscriber's setups of Foundry VTT, planned in the catalogue. A project's **base** is a setup as it is, or
 * as it is to be: a Foundry VTT core version, a game system at a version, and modules at versions. Its **hypotheticals**
 * are setups it might become, each of which the catalogue plans the way to, from the base.
 */
import { foundryOrder, rangeOps, relationshipRange } from '@mondarth/fvtt-resolver';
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
  /**
   * In a hypothetical, what is pinned at the version chosen (`PIN_CORE`, `PIN_SYSTEM`, `pinModule(id)`): a plan keeps
   * them, and takes the rest from the base, at the newest versions that work with them.
   */
  pinned: z
    .array(z.string().min(1).max(110))
    .max(MOST_MODULES + 2)
    .optional(),
  /** In a hypothetical, the base's modules it is without, by ID. */
  removed: z.array(z.string().min(1).max(100)).max(MOST_MODULES).optional(),
});
export type ProjectSetup = z.infer<typeof ProjectSetup>;

/** What pins a setup's Foundry VTT version. */
export const PIN_CORE = 'core';

/** What pins a setup's game system's version. */
export const PIN_SYSTEM = 'system';

/**
 * What pins a module's version in a setup.
 * @param id - The module's ID
 * @returns The pin
 */
export const pinModule = (id: string): string => `module:${id}`;

/**
 * A hypothetical as it is: its project's base, but what it pins, at the versions it pins them, without the base's
 * modules it removed, and with the modules it added. What it does not pin follows the base, as the base changes.
 * @param base - Its project's base
 * @param kept - The hypothetical, as kept
 * @returns It
 */
export function hypotheticalSetup(base: ProjectSetup, kept: ProjectSetup): ProjectSetup {
  const pinned = kept.pinned ?? [];
  const removed = kept.removed ?? [];
  const inBase = new Set(base.modules.map(module => module.id));
  const modules = [
    ...base.modules
      .filter(module => !removed.includes(module.id))
      .map(module =>
        pinned.includes(pinModule(module.id)) ? (kept.modules.find(own => own.id === module.id) ?? module) : module,
      ),
    ...kept.modules.filter(module => !inBase.has(module.id) && !removed.includes(module.id)),
  ];
  return {
    core: pinned.includes(PIN_CORE) ? kept.core : base.core,
    system: pinned.includes(PIN_SYSTEM) ? kept.system : base.system,
    modules,
    pinned: pinned.filter(
      pin => pin === PIN_CORE || pin === PIN_SYSTEM || modules.some(module => pinModule(module.id) === pin),
    ),
    removed: removed.filter(id => inBase.has(id)),
  };
}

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

/** A module a release needs, as a project takes it in: its ID, its title, and the version chosen of it. */
export interface RequiredModule {
  readonly id: string;
  readonly title: string;
  readonly version: string;
}

/** A package's title and every version the catalogue knows of it, newest first. */
export interface PackageVersions {
  readonly title: string;
  readonly versions: readonly string[];
  /** The game systems each version is for, by version, each with the versions of it declared; none, and it is for any. */
  readonly systems?: Readonly<Record<string, readonly SystemNeed[]>>;
}

/** A game system a version of a module is for, with the versions of it declared. */
export interface SystemNeed {
  readonly id: string;
  readonly minimum: string | null;
  readonly maximum: string | null;
}

const ops = rangeOps(foundryOrder);

/**
 * Whether a version of a module works with a game system, at a version: so it does if it is for no system in
 * particular, or is for that one, at versions that admit it; and so it is taken to, if what it is for is not known.
 * @param needs - The game systems it is for, if known
 * @param system - The game system
 * @param system.id - Its ID
 * @param system.version - Its version
 * @returns Whether it does
 */
export function worksWith(
  needs: readonly SystemNeed[] | undefined,
  system: { readonly id: string; readonly version: string },
): boolean {
  if (needs === undefined || needs.length === 0) return true;
  const need = needs.find(kept => kept.id === system.id);
  if (need === undefined) return false;
  const range = relationshipRange(
    foundryOrder,
    {
      ...(need.minimum !== null && need.minimum !== '' && { minimum: need.minimum }),
      ...(need.maximum !== null && need.maximum !== '' && { maximum: need.maximum }),
    },
    'foundry',
  );
  return range === undefined || ops.contains(range, system.version);
}

/**
 * Asks the catalogue for a package's title and versions.
 * @param type - Whether it is a module or a game system
 * @param id - Its ID
 * @returns They
 */
export type LookUpVersions = (type: 'module' | 'system', id: string) => Promise<PackageVersions>;

/** What can be done with projects, from the tree of a user's own part of the catalogue. */
export interface ProjectActions {
  /** Makes a project. */
  readonly onNew: () => void;
  /** Offers the projects deleted in the last day, to restore one. */
  readonly onRestoreDeleted: () => void;
  /** Opens a project's base, or one of its hypotheticals. */
  readonly onOpen: (project: Project, hypothetical?: Hypothetical) => void;
  /** Makes a hypothetical of a project. */
  readonly onNewHypothetical: (project: Project) => void;
  /** Offers a project's hypotheticals deleted in the last day, to restore one. */
  readonly onRestoreHypotheticals: (project: Project) => void;
  /** Renames a project, or one of its hypotheticals. */
  readonly onRename: (project: Project, name: string, hypothetical?: Hypothetical) => void;
  /** Deletes a project, or one of its hypotheticals. */
  readonly onDelete: (project: Project, hypothetical?: Hypothetical) => void;
}

/**
 * The id of a project's node in the tree, or of one of its hypotheticals'.
 * @param project - The project
 * @param hypothetical - The hypothetical, if it is one
 * @returns The id
 */
export const projectNodeId = (project: Pick<Project, 'id'>, hypothetical?: Pick<Hypothetical, 'id'>): string =>
  hypothetical === undefined ? `project-${String(project.id)}` : `hypothetical-${String(hypothetical.id)}`;

/** What invalidating reloads a user's projects by. */
export const PROJECTS = 'catalogue:projects';
