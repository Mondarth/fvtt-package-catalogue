<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import { BASE } from '../../../../tests/support/project-samples.js';
  import YourCatalogue from './YourCatalogue.svelte';

  import type { FavouritePackage } from '#lib/browse.js';
  import type { Project } from '#lib/projects.js';

  /**
   * The signed-in user's own part of the catalogue, above the search and filters: their projects and the filters they
   * saved, each saved filter's menu applying, renaming or deleting it. Projects are a subscriber's: those without a
   * subscription are told so, and those whose has lapsed that theirs are read-only.
   */
  const { Story } = defineMeta({
    title: 'Browse/YourCatalogue',
    component: YourCatalogue,
    tags: ['autodocs'],
    args: {
      savedFilters: [
        { id: 1, name: 'Saved Filter 1', query: 'q=dice' },
        { id: 2, name: 'Sheets for dnd5e', query: 'system=dnd5e&tag=sheets' },
      ],
      subscription: 'active',
      subscribeHref: 'https://accounts.example.org/subscription',
      onApply: fn(),
      onRename: fn(),
      onDelete: fn(),
      restorable: 2,
      onRestoreDeleted: fn(),
    },
  });

  /**
   * Opens a saved filter's menu, from the keyboard, and chooses one of its entries.
   * @param body - The page's body, where the menu opens
   * @param item - The filter's node
   * @param choice - What to choose
   */
  const PROJECTS: Project[] = [
    {
      id: 1,
      name: 'Saturday table',
      base: BASE,
      hypotheticals: [{ id: 11, name: 'Up to 14', setup: { ...BASE, core: '14.360' }, plan: null }],
    },
  ];

  /** A subscriber's favourites, in the order made. */
  const FAVOURITES: FavouritePackage[] = [
    { type: 'module', id: 'dice-so-nice', title: 'Dice So Nice!' },
    { type: 'system', id: 'dnd5e', title: 'Dungeons & Dragons Fifth Edition' },
  ];

  const projectActions = {
    onNew: fn(),
    onRestoreDeleted: fn(),
    onOpen: fn(),
    onNewHypothetical: fn(),
    onRestoreHypotheticals: fn(),
    onRename: fn(),
    onDelete: fn(),
  };

  /**
   * The entries of a node's menu, from the keyboard: their names, and which are disabled.
   * @param body - The page's body, where the menu opens
   * @param item - The node
   * @returns The entries
   */
  async function entriesOf(body: HTMLElement, item: HTMLElement): Promise<string[]> {
    item.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await waitFor(() => {
      const found = body.querySelector('[role="menu"]');
      if (!(found instanceof HTMLElement)) throw new Error('No menu');
      return found;
    });
    const entries = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].map(
      entry => `${entry.textContent.trim()}${entry.disabled ? ' (disabled)' : ''}`,
    );
    await userEvent.keyboard('{Escape}');
    return entries;
  }

  async function choose(body: HTMLElement, item: HTMLElement, choice: string): Promise<void> {
    item.focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const menu = await waitFor(() => {
      const found = body.querySelector('[role="menu"]');
      if (!(found instanceof HTMLElement)) throw new Error('No menu');
      return found;
    });
    const entry = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
      candidate => candidate.textContent.trim() === choice,
    );
    if (entry === undefined) throw new Error(`No ${choice}`);
    await userEvent.click(entry);
  }
</script>

<Story
  name="A subscriber's"
  play={async ({ canvas, canvasElement, args }) => {
    const body = canvasElement.ownerDocument.body;
    const tree = canvas.getByRole('tree', { name: 'Your catalogue' });
    await expect(tree).toBeVisible();
    await expect(canvas.getByRole('treeitem', { name: /^Projects/ })).toHaveTextContent('none yet');
    // Their saved filters, each with its menu: Apply, Rename, Delete.
    const first = canvas.getByRole('treeitem', { name: /^Saved Filter 1/ });
    await choose(body, first, 'Apply');
    await expect(args.onApply).toHaveBeenCalledWith({ id: 1, name: 'Saved Filter 1', query: 'q=dice' });
    await choose(body, first, 'Rename');
    // Its name chosen in place, typed over.
    await expect(await canvas.findByRole('textbox', { name: 'Name of Saved Filter 1' })).toHaveFocus();
    await userEvent.keyboard('Dice{Enter}');
    await expect(args.onRename).toHaveBeenCalledWith({ id: 1, name: 'Saved Filter 1', query: 'q=dice' }, 'Dice');
    await choose(body, canvas.getByRole('treeitem', { name: /^Sheets for dnd5e/ }), 'Delete');
    await expect(args.onDelete).toHaveBeenCalledWith({
      id: 2,
      name: 'Sheets for dnd5e',
      query: 'system=dnd5e&tag=sheets',
    });
    // The saved filters' own menu offers those deleted, to restore one.
    await choose(body, canvas.getByRole('treeitem', { name: /^Saved filters/ }), 'Restore…');
    await expect(args.onRestoreDeleted).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole('button', { name: 'Actions for your saved filters' })).toBeInTheDocument();
    // Projects have no menu; a subscriber is told nothing.
    canvas.getByRole('treeitem', { name: /^Projects/ }).focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await expect(body.querySelector('[role="menu"]')).toBeNull();
    await expect(canvas.queryByRole('note')).toBeNull();
  }} />

<Story
  name="Nothing saved, no subscription"
  args={{ savedFilters: [], subscription: 'none', restorable: 0 }}
  play={async ({ canvas, canvasElement, args }) => {
    // Nothing deleted in the last day: nothing to restore.
    canvas.getByRole('treeitem', { name: /^Saved filters/ }).focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    const restore = await waitFor(() => {
      const found = canvasElement.ownerDocument.body.querySelector('[role="menuitem"]');
      if (!(found instanceof HTMLElement)) throw new Error('No menu');
      return found;
    });
    await expect(restore).toBeDisabled();
    await userEvent.keyboard('{Enter}{Escape}');
    await expect(args.onRestoreDeleted).not.toHaveBeenCalled();
    await expect(canvas.getByRole('treeitem', { name: /^Saved filters/ })).toHaveTextContent('none yet');
    const note = canvas.getByRole('note');
    await expect(note).toHaveTextContent('Projects are for subscribers.');
    await expect(canvas.getByRole('link', { name: 'Subscribe' })).toHaveAttribute(
      'href',
      'https://accounts.example.org/subscription',
    );
  }} />

<Story
  name="A subscription lapsed"
  args={{ subscription: 'lapsed' }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('note')).toHaveTextContent(
      'Your subscription has lapsed: your projects are read-only.',
    );
    await expect(canvas.getByRole('link', { name: 'Renew' })).toBeVisible();
  }} />

<Story
  name="Subscription not known"
  args={{ subscription: null }}
  play={async ({ canvas }) => {
    // Should the accounts not say, nothing is said.
    await expect(canvas.queryByRole('note')).toBeNull();
  }} />

<Story
  name="A subscriber's projects"
  args={{
    projects: PROJECTS,
    restorableProjects: 1,
    restorableHypotheticals: [PROJECTS[0]?.id ?? 0],
    open: 'hypothetical-11',
    projectActions,
  }}
  play={async ({ canvas, canvasElement }) => {
    const body = canvasElement.ownerDocument.body;
    const project = canvas.getByRole('treeitem', { name: /^Saturday table/ });
    const hypothetical = canvas.getByRole('treeitem', { name: /^Up to 14/ });
    // The one open is selected.
    await expect(hypothetical).toHaveAttribute('aria-selected', 'true');
    await expect(await entriesOf(body, canvas.getByRole('treeitem', { name: /^Projects/ }))).toEqual([
      'New project',
      'Restore…',
    ]);
    await expect(await entriesOf(body, project)).toEqual([
      'Open',
      'New hypothetical',
      'Restore hypothetical…',
      'Rename',
      'Delete',
    ]);
    await expect(await entriesOf(body, hypothetical)).toEqual(['Open', 'Rename', 'Delete']);
    // Selected, a project opens; so does a hypothetical, by its menu.
    await userEvent.click(project.querySelector('.row') ?? project);
    await expect(projectActions.onOpen).toHaveBeenLastCalledWith(PROJECTS[0], undefined);
    await choose(body, hypothetical, 'Open');
    await expect(projectActions.onOpen).toHaveBeenLastCalledWith(PROJECTS[0], PROJECTS[0]?.hypotheticals[0]);
    await choose(body, canvas.getByRole('treeitem', { name: /^Projects/ }), 'New project');
    await expect(projectActions.onNew).toHaveBeenCalledTimes(1);
    await choose(body, canvas.getByRole('treeitem', { name: /^Projects/ }), 'Restore…');
    await expect(projectActions.onRestoreDeleted).toHaveBeenCalledTimes(1);
    await choose(body, project, 'New hypothetical');
    await expect(projectActions.onNewHypothetical).toHaveBeenCalledWith(PROJECTS[0]);
    // A hypothetical of it deleted in the last day can be restored.
    await choose(body, project, 'Restore hypothetical…');
    await expect(projectActions.onRestoreHypotheticals).toHaveBeenCalledWith(PROJECTS[0]);
    // Renamed in place, project and hypothetical alike.
    await choose(body, hypothetical, 'Rename');
    await expect(await canvas.findByRole('textbox', { name: 'Name of Up to 14' })).toHaveFocus();
    await userEvent.keyboard('Up to 14, dnd5e 5{Enter}');
    await expect(projectActions.onRename).toHaveBeenLastCalledWith(
      PROJECTS[0],
      'Up to 14, dnd5e 5',
      PROJECTS[0]?.hypotheticals[0],
    );
    await choose(body, project, 'Rename');
    await userEvent.keyboard('Sunday table{Enter}');
    await expect(projectActions.onRename).toHaveBeenLastCalledWith(PROJECTS[0], 'Sunday table', undefined);
    await choose(body, project, 'Delete');
    await expect(projectActions.onDelete).toHaveBeenLastCalledWith(PROJECTS[0], undefined);
    await expect(canvas.getByRole('button', { name: 'Actions for your projects' })).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Actions for Saturday table' })).toBeInTheDocument();
  }} />

<Story
  name="A lapsed subscriber's projects"
  args={{ projects: PROJECTS, subscription: 'lapsed', restorableProjects: 1, projectActions }}
  play={async ({ canvas, canvasElement }) => {
    const body = canvasElement.ownerDocument.body;
    // Opened, but not changed.
    await expect(await entriesOf(body, canvas.getByRole('treeitem', { name: /^Projects/ }))).toEqual([
      'New project (disabled)',
      'Restore… (disabled)',
    ]);
    await expect(await entriesOf(body, canvas.getByRole('treeitem', { name: /^Saturday table/ }))).toEqual([
      'Open',
      'New hypothetical (disabled)',
      'Restore hypothetical… (disabled)',
      'Rename (disabled)',
      'Delete (disabled)',
    ]);
  }} />

<Story
  name="Without projects to act on"
  args={{ projects: PROJECTS }}
  play={async ({ canvas, canvasElement }) => {
    // Given nothing to do with projects, their menus are empty, and selecting one opens nothing.
    const body = canvasElement.ownerDocument.body;
    canvas.getByRole('treeitem', { name: /^Projects/ }).focus();
    await userEvent.keyboard('{Shift>}{F10}{/Shift}');
    await expect(body.querySelector('[role="menu"]')).toBeNull();
    await userEvent.click(canvas.getByRole('treeitem', { name: /^Saturday table/ }).querySelector('.row') ?? body);
  }} />

<Story
  name="A subscriber's favourites"
  args={{
    favourites: FAVOURITES,
    onShowFavourite: fn(),
    onRemoveFavourite: fn(),
  }}
  play={async ({ canvas, canvasElement, args }) => {
    const body = canvasElement.ownerDocument.body;
    // Listed under their own heading, in the order made.
    const heading = canvas.getByRole('treeitem', { name: /^Favourites/ });
    await expect(heading).toHaveAttribute('aria-expanded', 'true');
    const dice = canvas.getByRole('treeitem', { name: /^Dice So Nice!/ });
    await expect(canvas.getByRole('treeitem', { name: /^Dungeons & Dragons Fifth Edition/ })).toBeVisible();
    await expect(await entriesOf(body, dice)).toEqual(['Show', 'Remove from favourites']);
    // Shown, a search for it; removed, taken from them.
    await choose(body, dice, 'Show');
    await expect(args.onShowFavourite).toHaveBeenCalledWith(FAVOURITES[0]);
    await choose(body, dice, 'Remove from favourites');
    await expect(args.onRemoveFavourite).toHaveBeenCalledWith(FAVOURITES[0]);
    // Selected, shown.
    await userEvent.click(dice.querySelector('.row') ?? body);
    await expect(args.onShowFavourite).toHaveBeenCalledTimes(2);
  }} />

<Story
  name="No favourites yet"
  args={{ favourites: [] }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('treeitem', { name: /^Favourites/ })).toHaveTextContent('None yet');
  }} />

<Story
  name="A lapsed subscriber's favourites"
  args={{ subscription: 'lapsed', favourites: [{ type: 'module', id: 'dice-so-nice', title: 'Dice So Nice!' }] }}
  play={async ({ canvas, canvasElement }) => {
    // Kept, to show, but not changed.
    const body = canvasElement.ownerDocument.body;
    await expect(await entriesOf(body, canvas.getByRole('treeitem', { name: /^Dice So Nice!/ }))).toEqual([
      'Show',
      'Remove from favourites (disabled)',
    ]);
  }} />

<Story
  name="No subscription, no favourites"
  args={{ subscription: 'none' }}
  play={async ({ canvas }) => {
    await expect(canvas.queryByRole('treeitem', { name: /^Favourites/ })).toBeNull();
  }} />
