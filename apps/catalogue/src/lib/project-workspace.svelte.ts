/**
 * The project open on the home page, and what is done with a subscriber's projects there: which project, and which of
 * its setups, the base or a hypothetical, is open; the setup being changed, which packages are added to from the
 * catalogue's list; and making, saving, renaming, deleting and restoring projects and hypotheticals, each saying, in
 * the page's toast, what was done, or that it could not be.
 */
import { m } from './paraglide/messages.js';
import {
  EMPTY_SETUP,
  hypotheticalSetup,
  PIN_CORE,
  PIN_SYSTEM,
  pinModule,
  planIsCurrent,
  projectNodeId,
} from './projects.js';
import {
  createHypothetical,
  createProject,
  deleteHypothetical,
  deleteProject,
  planHypothetical,
  resetHypothetical,
  restoreHypothetical,
  requiredModules,
  restoreProject,
  updateHypothetical,
  updateProject,
} from './projects-client.js';

import type { BrowseEntry } from './browse.js';
import type { Hypothetical, Plan, Project, ProjectActions, ProjectSetup } from './projects.js';

/** What the workspace needs of the page. */
export interface WorkspaceHost {
  /** The user's projects, as the page has them now. */
  readonly projects: () => readonly Project[];
  /** Says something in the page's toast, with something to do about it, if anything. */
  readonly tell: (message: string, action?: { readonly label: string; readonly onAction: () => void }) => void;
  /** Has the projects again, after a change. */
  readonly reload: () => Promise<void>;
}

/** The project open on the home page, and what is done with projects there. */
export class ProjectWorkspace {
  readonly #host: WorkspaceHost;
  /** Which project, and which of its hypotheticals, if one, is open. */
  #open: { readonly project: number; readonly hypothetical: number | null } | null = $state(null);
  /** The setup open, as it is being changed. */
  draft: ProjectSetup = $state(EMPTY_SETUP);
  /**
   * The modules just taken in, as a module added needed them, by ID: shown apart until anything else is done but
   * removing one of them.
   */
  #required: readonly string[] = $state([]);

  /** @param host - What the workspace needs of the page */
  constructor(host: WorkspaceHost) {
    this.#host = host;
  }

  /** The project open, if one is, and is still there. */
  get project(): Project | undefined {
    const open = this.#open;
    return open === null ? undefined : this.#host.projects().find(project => project.id === open.project);
  }

  /** The hypothetical open, if one is. */
  get hypothetical(): Hypothetical | undefined {
    const hypothetical = this.#open?.hypothetical;
    return this.project?.hypotheticals.find(kept => kept.id === hypothetical);
  }

  /** The setup open, as it is kept, if one is open: a hypothetical's, its base's with what it pins, removes and adds. */
  get saved(): ProjectSetup | undefined {
    const project = this.project;
    if (project === undefined) return undefined;
    if (this.#open?.hypothetical === null) return project.base;
    const hypothetical = this.hypothetical;
    return hypothetical === undefined ? undefined : hypotheticalSetup(project.base, hypothetical.setup);
  }

  /**
   * A setup changed, as the one open has it: a hypothetical's, of its base, so that what is unpinned follows the base.
   * @param setup - The setup
   * @returns It
   */
  #asOpen(setup: ProjectSetup): ProjectSetup {
    const project = this.project;
    return project === undefined || this.hypothetical === undefined ? setup : hypotheticalSetup(project.base, setup);
  }

  /** Whether a plan is being made. */
  planning = $state(false);

  /** The plan of the hypothetical open, if one is, and it has one. */
  get plan(): Plan | null {
    return this.hypothetical?.plan ?? null;
  }

  /**
   * Whether the plan of the hypothetical open is of it as it is: of its base and it as they are kept, and nothing
   * changed since but not kept.
   */
  get planCurrent(): boolean {
    const { plan, project, saved } = this;
    return (
      plan !== null &&
      project !== undefined &&
      saved !== undefined &&
      planIsCurrent(plan, project.base, saved) &&
      JSON.stringify(saved) === JSON.stringify(this.draft)
    );
  }

  /** The versions a plan, current and ready, gives what the hypothetical open does not pin, by pin key. */
  get #planned(): Readonly<Record<string, string>> {
    const outcome = this.plan?.outcome;
    if (outcome?.kind !== 'ready' || !this.planCurrent) return {};
    /* v8 ignore next -- a hypothetical's draft, as kept, so its plan current, always says what it pins */
    const pinned = this.draft.pinned ?? [];
    return Object.fromEntries(Object.entries(outcome.versions).filter(([key]) => !pinned.includes(key)));
  }

  /**
   * The setup open, as it is shown: as it is being changed, but, while its plan is current and ready, what it does not
   * pin at the versions planned.
   */
  get shown(): ProjectSetup {
    const planned = this.#planned;
    const setup = this.draft;
    if (Object.keys(planned).length === 0) return setup;
    return {
      ...setup,
      core: planned[PIN_CORE] ?? setup.core,
      system: setup.system === null ? null : { ...setup.system, version: planned[PIN_SYSTEM] ?? setup.system.version },
      modules: setup.modules.map(module => ({ ...module, version: planned[pinModule(module.id)] ?? module.version })),
    };
  }

  /** What the plan changes from the base, of what the hypothetical open does not pin, by pin key: shown apart. */
  get planned(): readonly string[] {
    const shown = this.shown;
    const draft = this.draft;
    if (shown === draft) return [];
    return [
      ...(shown.core === draft.core ? [] : [PIN_CORE]),
      ...(shown.system?.version === draft.system?.version ? [] : [PIN_SYSTEM]),
      ...shown.modules
        .filter((module, at) => module.version !== draft.modules[at]?.version)
        .map(module => pinModule(module.id)),
    ];
  }

  /** Plans the way from its project's base to the hypothetical open, as both are kept, and says so. */
  makePlan(): Promise<void> {
    const hypothetical = this.hypothetical;
    if (hypothetical === undefined) return Promise.resolve();
    this.planning = true;
    return this.#changing(async () => {
      try {
        await planHypothetical(hypothetical);
        this.#host.tell(m.plan_made({ name: hypothetical.name }));
      } finally {
        this.planning = false;
      }
    });
  }

  /** Resets the hypothetical open: its plan is gone, and what it does not pin is its base's again. */
  reset(): Promise<void> {
    const hypothetical = this.hypothetical;
    if (hypothetical === undefined) return Promise.resolve();
    return this.#changing(async () => {
      await resetHypothetical(hypothetical);
      this.#host.tell(m.plan_reset({ name: hypothetical.name }));
    });
  }

  /** The modules just taken in as a module added needed them, by ID. */
  get required(): readonly string[] {
    return this.#required;
  }

  /**
   * Changes the setup being changed, as its editor does: the modules just taken in are shown apart no more, unless
   * all that changed is that one of them was removed.
   * @param setup - The setup, changed
   */
  change(setup: ProjectSetup): void {
    const before = this.draft;
    const removed = before.modules.filter(module => !setup.modules.some(kept => kept.id === module.id));
    const onlyRemoved =
      removed.length === 1 &&
      removed.every(module => this.#required.includes(module.id)) &&
      setup.modules.length === before.modules.length - 1 &&
      setup.core === before.core &&
      JSON.stringify(setup.system) === JSON.stringify(before.system);
    this.#required = onlyRemoved ? this.#required.filter(id => !removed.some(module => module.id === id)) : [];
    this.draft = this.#asOpen(setup);
  }

  /** The node in the tree of what is open, if anything. */
  get node(): string | null {
    const project = this.project;
    if (project === undefined) return null;
    return projectNodeId(project, this.hypothetical);
  }

  /**
   * Opens a project's base, or one of its hypotheticals: its setup is the one changed, from as it is kept.
   * @param project - The project
   * @param hypothetical - The hypothetical, if one
   */
  open(project: Project, hypothetical?: Hypothetical): void {
    this.#open = { project: project.id, hypothetical: hypothetical?.id ?? null };
    this.draft = hypothetical === undefined ? project.base : hypotheticalSetup(project.base, hypothetical.setup);
    this.#required = [];
  }

  /** Closes the project open. */
  close(): void {
    this.#open = null;
    this.#required = [];
  }

  /**
   * Adds a package to the setup open, at a version: a module to its modules, or in place of the version it had; a game
   * system as its system. In a hypothetical, the version chosen is pinned; the modules it needs come unpinned, for a
   * plan to choose.
   * @param entry - The package
   * @param version - The version
   */
  async add(entry: BrowseEntry, version: string): Promise<void> {
    const name = this.hypothetical?.name ?? this.project?.name ?? '';
    this.#required = [];
    // In a hypothetical, what is chosen is pinned, and, removed before, is not now; a base has neither.
    const pinning = (setup: ProjectSetup, pin: string, id?: string): ProjectSetup =>
      this.hypothetical === undefined
        ? setup
        : {
            ...setup,
            pinned: [...(setup.pinned ?? []).filter(kept => kept !== pin), pin],
            ...(id !== undefined && { removed: (setup.removed ?? []).filter(kept => kept !== id) }),
          };
    if (entry.type === 'system') {
      this.draft = this.#asOpen(pinning({ ...this.draft, system: { id: entry.id, version } }, PIN_SYSTEM));
      this.#host.tell(m.project_system_set({ title: entry.title, name }));
      return;
    }
    const others = this.draft.modules.filter(module => module.id !== entry.id);
    this.draft = this.#asOpen(
      pinning({ ...this.draft, modules: [...others, { id: entry.id, version }] }, pinModule(entry.id), entry.id),
    );
    // What it needs comes with it, but what the setup has already, and is shown apart.
    let needed: readonly { readonly id: string; readonly version: string }[] = [];
    try {
      needed = await requiredModules('module', entry.id, version);
    } catch {
      // Not known now: the module alone is added.
    }
    const taken = needed.filter(module => !this.draft.modules.some(kept => kept.id === module.id));
    this.draft = this.#asOpen({
      ...this.draft,
      modules: [...this.draft.modules, ...taken.map(module => ({ id: module.id, version: module.version }))],
      ...(this.draft.removed !== undefined && {
        removed: this.draft.removed.filter(id => !taken.some(module => module.id === id)),
      }),
    });
    this.#required = taken.map(module => module.id);
    this.#host.tell(
      taken.length === 0
        ? m.project_added({ title: entry.title, name })
        : m.project_added_with({ title: entry.title, name, count: String(taken.length) }),
    );
  }

  /**
   * Does something with the projects, then has them again, or says it could not be done.
   * @param change - What
   */
  async #changing(change: () => Promise<void>): Promise<void> {
    try {
      await change();
    } catch {
      this.#host.tell(m.saved_filter_failed());
    }
    await this.#host.reload();
  }

  /**
   * Keeps the setup open, as changed.
   * @param setup - The setup
   */
  save(setup: ProjectSetup): Promise<void> {
    const project = this.project;
    const hypothetical = this.hypothetical;
    return this.#changing(async () => {
      if (project === undefined) return;
      if (hypothetical === undefined) await updateProject(project, { base: setup });
      else await updateHypothetical(hypothetical, { setup });
      this.#required = [];
      this.#host.tell(m.project_saved({ name: hypothetical?.name ?? project.name }));
    });
  }

  /** Makes a project, and opens it. */
  create(): Promise<void> {
    return this.#changing(async () => {
      const made = await createProject();
      await this.#host.reload();
      this.open(made);
    });
  }

  /**
   * Makes a hypothetical of a project, and opens it.
   * @param project - The project
   */
  createHypothetical(project: Project): Promise<void> {
    return this.#changing(async () => {
      const made = await createHypothetical(project);
      await this.#host.reload();
      this.open(project, made);
    });
  }

  /**
   * Renames a project, or one of its hypotheticals.
   * @param project - The project
   * @param name - Its new name
   * @param hypothetical - The hypothetical, if one
   */
  rename(project: Project, name: string, hypothetical?: Hypothetical): Promise<void> {
    return this.#changing(() =>
      hypothetical === undefined ? updateProject(project, { name }) : updateHypothetical(hypothetical, { name }),
    );
  }

  /**
   * Deletes a project, or one of its hypotheticals, closing it if open, and offers to undo it.
   * @param project - The project
   * @param hypothetical - The hypothetical, if one
   */
  remove(project: Project, hypothetical?: Hypothetical): Promise<void> {
    return this.#changing(async () => {
      if (hypothetical === undefined) await deleteProject(project);
      else await deleteHypothetical(hypothetical);
      const open = this.#open;
      if (
        open !== null &&
        open.project === project.id &&
        (hypothetical === undefined || open.hypothetical === hypothetical.id)
      )
        this.close();
      this.#host.tell(m.project_deleted({ name: hypothetical?.name ?? project.name }), {
        label: m.saved_filter_undo(),
        onAction: () =>
          void this.#changing(() =>
            hypothetical === undefined ? restoreProject(project) : restoreHypothetical(hypothetical),
          ),
      });
    });
  }

  /**
   * Restores a project deleted, and says so.
   * @param project - The project
   * @param project.id - Its id
   * @param project.name - Its name
   */
  restore(project: { readonly id: number; readonly name: string }): Promise<void> {
    return this.#changing(async () => {
      await restoreProject(project);
      this.#host.tell(m.project_restored({ name: project.name }));
    });
  }

  /**
   * Restores a hypothetical deleted, and says so.
   * @param hypothetical - The hypothetical
   * @param hypothetical.id - Its id
   * @param hypothetical.name - Its name
   */
  restoreHypothetical(hypothetical: { readonly id: number; readonly name: string }): Promise<void> {
    return this.#changing(async () => {
      await restoreHypothetical(hypothetical);
      this.#host.tell(m.project_restored({ name: hypothetical.name }));
    });
  }

  /**
   * What can be done with projects from the tree, opening the restore dialogs by the page's own means.
   * @param offerDeleted - Opens the dialog of projects deleted
   * @param offerDeletedHypotheticals - Opens the dialog of a project's hypotheticals deleted
   * @returns The actions
   */
  actions(offerDeleted: () => void, offerDeletedHypotheticals: (project: Project) => void): ProjectActions {
    return {
      onNew: () => void this.create(),
      onRestoreDeleted: offerDeleted,
      onRestoreHypotheticals: offerDeletedHypotheticals,
      onOpen: (project, hypothetical) => {
        this.open(project, hypothetical);
      },
      onNewHypothetical: project => void this.createHypothetical(project),
      onRename: (project, name, hypothetical) => void this.rename(project, name, hypothetical),
      onDelete: (project, hypothetical) => void this.remove(project, hypothetical),
    };
  }
}
