import { describe, expect, it, vi } from 'vitest';

import { ProjectWorkspace } from '../../src/lib/project-workspace.svelte.js';
import { messagesOf } from './support/messages.js';

import type { BrowseEntry } from '../../src/lib/browse.js';
import type { Project } from '../../src/lib/projects.js';

const en = messagesOf('en');
const BASE = { core: '13.351', system: null, modules: [{ id: 'dice-so-nice', version: '5.2.0' }] };
const PROJECT: Project = { id: 1, name: 'Saturday table', base: BASE, hypotheticals: [] };

/** A package in the list. */
const entry = (type: 'module' | 'system', id: string, title: string): BrowseEntry => ({
  type,
  id,
  title,
  author: null,
  summary: null,
  tags: [],
  premium: false,
  versions: ['1.0.0'],
});

/** A workspace of the project, telling what it says. */
function workspaceOf(projects: Project[] = [PROJECT]) {
  const tell = vi.fn();
  const reload = vi.fn(() => Promise.resolve());
  return { workspace: new ProjectWorkspace({ projects: () => projects, tell, reload }), tell, reload };
}

describe('the project open', () => {
  it('is none at first, nothing to show, nor to keep', async () => {
    const { workspace, reload } = workspaceOf();
    expect(workspace.project).toBeUndefined();
    expect(workspace.saved).toBeUndefined();
    expect(workspace.node).toBeNull();
    await workspace.save(BASE);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('takes a game system as its system, and a module in place of the version it had', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json([]))),
    );
    const { workspace, tell } = workspaceOf();
    workspace.open(PROJECT);
    await workspace.add(entry('system', 'dnd5e', 'D&D'), '5.2.4');
    expect(workspace.draft.system).toEqual({ id: 'dnd5e', version: '5.2.4' });
    expect(tell).toHaveBeenLastCalledWith(
      en.project_system_set.replace('{title}', 'D&D').replace('{name}', 'Saturday table'),
    );
    await workspace.add(entry('module', 'dice-so-nice', 'Dice So Nice!'), '5.2.1');
    expect(workspace.draft.modules).toEqual([{ id: 'dice-so-nice', version: '5.2.1' }]);
    vi.unstubAllGlobals();
  });

  it('is gone once its project is', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    const projects = [PROJECT];
    const { workspace } = workspaceOf(projects);
    workspace.open(PROJECT);
    expect(workspace.node).toBe('project-1');
    projects.pop();
    expect(workspace.project).toBeUndefined();
    expect(workspace.node).toBeNull();
    // Added to, with none open, it is named by nothing.
    // Added to, with none open, it is named by nothing; what the module needs, not known, is not added.
    await workspace.add(entry('module', 'x', 'X'), '1.0.0');
    expect(workspace.draft.modules).toContainEqual({ id: 'x', version: '1.0.0' });
    vi.unstubAllGlobals();
  });
});

describe('what a module added needs', () => {
  const NEEDED = [
    { id: 'lib-wrapper', title: 'libWrapper', version: '1.12.0' },
    { id: 'socketlib', title: 'socketlib', version: '1.1.0' },
    { id: 'dice-so-nice', title: 'Dice So Nice!', version: '5.2.1' },
  ];

  /** A workspace of the project open, a module added that needs libWrapper, socketlib and Dice So Nice!. */
  async function added() {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(Response.json(NEEDED)));
    vi.stubGlobal('fetch', fetch);
    const opened = workspaceOf();
    opened.workspace.open(PROJECT);
    await opened.workspace.add(entry('module', 'midi-qol', 'Midi QOL'), '13.0.53');
    vi.unstubAllGlobals();
    return { ...opened, fetch };
  }

  it('comes with it, but what the setup has already, shown apart', async () => {
    const { workspace, tell, fetch } = await added();
    expect(fetch).toHaveBeenCalledWith('/browse/requires?type=module&id=midi-qol&version=13.0.53', { method: 'GET' });
    expect(workspace.draft.modules).toEqual([
      { id: 'dice-so-nice', version: '5.2.0' },
      { id: 'midi-qol', version: '13.0.53' },
      { id: 'lib-wrapper', version: '1.12.0' },
      { id: 'socketlib', version: '1.1.0' },
    ]);
    expect(workspace.required).toEqual(['lib-wrapper', 'socketlib']);
    expect(tell).toHaveBeenLastCalledWith(
      en.project_added_with.replace('{title}', 'Midi QOL').replace('{name}', 'Saturday table').replace('{count}', '2'),
    );
  });

  it('is shown apart while one of them is removed, and no more once anything else changes', async () => {
    const { workspace } = await added();
    workspace.change({
      ...workspace.draft,
      modules: workspace.draft.modules.filter(module => module.id !== 'socketlib'),
    });
    expect(workspace.required).toEqual(['lib-wrapper']);
    // Another removed, not one of them: no more shown apart.
    workspace.change({
      ...workspace.draft,
      modules: workspace.draft.modules.filter(module => module.id !== 'midi-qol'),
    });
    expect(workspace.required).toEqual([]);
  });

  it('is shown apart no more once the setup changes otherwise, is kept, or another is opened', async () => {
    const first = await added();
    first.workspace.change({ ...first.workspace.draft, core: '14.360' });
    expect(first.workspace.required).toEqual([]);
    const second = await added();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
    );
    await second.workspace.save(second.workspace.draft);
    vi.unstubAllGlobals();
    expect(second.workspace.required).toEqual([]);
    const third = await added();
    third.workspace.close();
    expect(third.workspace.required).toEqual([]);
  });
});

describe('the project open, besides', () => {
  it('opens as kept, nothing shown apart', () => {
    const { workspace } = workspaceOf();
    workspace.open(PROJECT);
    expect(workspace.required).toEqual([]);
  });
});

describe('a hypothetical open', () => {
  const SYSTEM = { id: 'dnd5e', version: '5.1.10' };
  const base = {
    core: '13.351',
    system: SYSTEM,
    modules: [
      { id: 'dice-so-nice', version: '5.2.0' },
      { id: 'tidy5e-sheet', version: '10.0.2' },
    ],
  };
  const kept = {
    core: '14.360',
    system: { id: 'dnd5e', version: '4.4.0' },
    modules: [
      { id: 'dice-so-nice', version: '5.1.0' },
      { id: 'tidy5e-sheet', version: '9.0.0' },
      { id: 'midi-qol', version: '13.0.53' },
    ],
    pinned: ['core', 'module:tidy5e-sheet', 'module:gone'],
    removed: ['dice-so-nice', 'not-in-base'],
  };
  const project: Project = {
    id: 1,
    name: 'Saturday table',
    base,
    hypotheticals: [{ id: 11, name: 'Up to 14', setup: kept }],
  };

  it('is its base, but what it pins, removes and adds: what it does not pin follows the base', () => {
    const { workspace } = workspaceOf([project]);
    workspace.open(project, project.hypotheticals[0]);
    const shown = {
      core: '14.360',
      system: SYSTEM,
      modules: [
        { id: 'tidy5e-sheet', version: '9.0.0' },
        { id: 'midi-qol', version: '13.0.53' },
      ],
      pinned: ['core', 'module:tidy5e-sheet'],
      removed: ['dice-so-nice'],
    };
    expect(workspace.saved).toEqual(shown);
    expect(workspace.draft).toEqual(shown);
    // Unpinned, a version is the base's again; a module it added, removed, is gone.
    workspace.change({
      ...shown,
      pinned: ['module:tidy5e-sheet'],
      modules: [{ id: 'tidy5e-sheet', version: '9.0.0' }],
    });
    expect(workspace.draft).toEqual({
      ...shown,
      core: '13.351',
      pinned: ['module:tidy5e-sheet'],
      modules: [{ id: 'tidy5e-sheet', version: '9.0.0' }],
    });
  });

  it('pins a package added from the list, and takes back a module it removed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(Response.json([{ id: 'dice-so-nice', title: 'Dice', version: '5.2.0' }]))),
    );
    const { workspace } = workspaceOf([project]);
    workspace.open(project, project.hypotheticals[0]);
    await workspace.add(entry('system', 'pf2e', 'Pathfinder'), '6.0.0');
    expect(workspace.draft.system).toEqual({ id: 'pf2e', version: '6.0.0' });
    expect(workspace.draft.pinned).toContain('system');
    // What it needs, removed before, comes back, unpinned: its version the base's.
    await workspace.add(entry('module', 'midi-qol', 'Midi QOL'), '13.0.54');
    expect(workspace.draft.modules).toContainEqual({ id: 'midi-qol', version: '13.0.54' });
    expect(workspace.draft.modules).toContainEqual({ id: 'dice-so-nice', version: '5.2.0' });
    expect(workspace.draft.removed).toEqual([]);
    expect(workspace.draft.pinned).toContain('module:midi-qol');
    expect(workspace.draft.pinned).not.toContain('module:dice-so-nice');
    // A draft set without pins or removals is pinned all the same.
    workspace.draft = { core: null, system: null, modules: [] };
    await workspace.add(entry('module', 'midi-qol', 'Midi QOL'), '13.0.54');
    expect(workspace.draft.pinned).toContain('module:midi-qol');
    vi.unstubAllGlobals();
  });

  it('is the base, where it pins a module it holds not, and nothing once it is gone', () => {
    const sparse: Project = {
      ...project,
      hypotheticals: [
        { id: 12, name: 'Sparse', setup: { core: null, system: null, modules: [], pinned: ['module:dice-so-nice'] } },
      ],
    };
    const projects = [sparse];
    const { workspace } = workspaceOf(projects);
    workspace.open(sparse, sparse.hypotheticals[0]);
    expect(workspace.draft.modules[0]).toEqual({ id: 'dice-so-nice', version: '5.2.0' });
    projects[0] = { ...sparse, hypotheticals: [] };
    expect(workspace.saved).toBeUndefined();
  });
});
