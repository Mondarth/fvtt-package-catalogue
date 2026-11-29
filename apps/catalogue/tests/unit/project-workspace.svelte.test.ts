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

  it('takes a game system as its system, and a module in place of the version it had', () => {
    const { workspace, tell } = workspaceOf();
    workspace.open(PROJECT);
    workspace.add(entry('system', 'dnd5e', 'D&D'), '5.2.4');
    expect(workspace.draft.system).toEqual({ id: 'dnd5e', version: '5.2.4' });
    expect(tell).toHaveBeenLastCalledWith(
      en.project_system_set.replace('{title}', 'D&D').replace('{name}', 'Saturday table'),
    );
    workspace.add(entry('module', 'dice-so-nice', 'Dice So Nice!'), '5.2.1');
    expect(workspace.draft.modules).toEqual([{ id: 'dice-so-nice', version: '5.2.1' }]);
  });

  it('is gone once its project is', () => {
    const projects = [PROJECT];
    const { workspace } = workspaceOf(projects);
    workspace.open(PROJECT);
    expect(workspace.node).toBe('project-1');
    projects.pop();
    expect(workspace.project).toBeUndefined();
    expect(workspace.node).toBeNull();
    // Added to, with none open, it is named by nothing.
    workspace.add(entry('module', 'x', 'X'), '1.0.0');
    expect(workspace.draft.modules).toContainEqual({ id: 'x', version: '1.0.0' });
  });
});
