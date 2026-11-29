<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

  import RestoreFilters from './RestoreFilters.svelte';

  /**
   * The filters deleted in the last day, in a dialog, each with when it was deleted and a button that restores it to
   * the saved filters, five showing, the rest scrolled to. Opened from the saved filters' own menu ("Restore…"), which is
   * disabled while there are none.
   */
  const { Story } = defineMeta({
    title: 'Browse/RestoreFilters',
    component: RestoreFilters,
    tags: ['autodocs'],
    args: {
      open: true,
      deleted: [
        { id: 4, name: 'Sheets for dnd5e', query: 'system=dnd5e&tag=sheets', deletedAt: '2026-11-29T20:15:00.000Z' },
        { id: 2, name: 'Saved Filter 2', query: 'q=dice', deletedAt: '2026-11-29T09:40:00.000Z' },
      ],
      onRestore: fn(),
    },
  });
</script>

<Story
  name="Filters to restore"
  play={async ({ canvasElement, args }) => {
    const dialog = canvasElement.ownerDocument.querySelector('dialog');
    if (!(dialog instanceof HTMLElement)) throw new Error('No dialog');
    await expect(dialog).toHaveAccessibleName('Restore a deleted filter');
    await expect(dialog).toHaveTextContent('Filters deleted in the last day can be restored.');
    const items = dialog.querySelectorAll('li');
    await expect(items).toHaveLength(2);
    await expect(items[0]).toHaveTextContent('Sheets for dnd5e');
    await expect(items[0]).toHaveTextContent(/Deleted .*2026/);
    // Each is restored by its own button.
    const restore = [...dialog.querySelectorAll('button')].find(
      button => button.getAttribute('aria-label') === 'Restore Saved Filter 2',
    );
    if (restore === undefined) throw new Error('No button');
    await userEvent.click(restore);
    await expect(args.onRestore).toHaveBeenCalledWith(expect.objectContaining({ id: 2, name: 'Saved Filter 2' }));
    // Closed by its own button.
    const close = [...dialog.querySelectorAll('button')].find(button => button.textContent.trim() === 'Close');
    if (close === undefined) throw new Error('No close');
    await userEvent.click(close);
    await expect(dialog).not.toHaveAttribute('open');
  }} />

<Story
  name="None to restore"
  args={{ deleted: [] }}
  play={async ({ canvasElement }) => {
    await expect(canvasElement.ownerDocument.querySelector('dialog')).toHaveTextContent(
      'No filters were deleted in the last day.',
    );
  }} />

<Story
  name="Many to restore"
  args={{
    deleted: Array.from({ length: 8 }, (_, n) => ({
      id: n + 1,
      name: `Saved Filter ${String(n + 1)}`,
      query: '',
      deletedAt: '2026-11-29T20:15:00.000Z',
    })),
  }}
  play={async ({ canvasElement }) => {
    // Five show; the list scrolls to the rest, which the keyboard reaches too.
    const list = canvasElement.ownerDocument.querySelector('dialog ul');
    if (!(list instanceof HTMLElement)) throw new Error('No list');
    const items = list.querySelectorAll('li');
    await expect(items).toHaveLength(8);
    await expect(Math.round(list.getBoundingClientRect().bottom)).toBe(
      Math.round(items[4]?.getBoundingClientRect().bottom ?? 0),
    );
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    items[7]?.querySelector('button')?.focus();
    await expect(list.scrollTop).toBeGreaterThan(0);
  }} />
