<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import YourCatalogue from './YourCatalogue.svelte';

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
