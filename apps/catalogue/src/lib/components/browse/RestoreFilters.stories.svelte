<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import RestoreFrame from '../../../../tests/support/RestoreFrame.svelte';
  import RestoreFilters from './RestoreFilters.svelte';

  import type { DeletedFilter } from '#lib/browse.js';

  /**
   * The filters deleted in the last day, in a dialog: each with when it was deleted and a button that restores it to
   * the saved filters, five showing, the rest scrolled to. The saved filters' own menu opens it ("Restore…"), and is
   * disabled while there are none.
   */
  const { Story } = defineMeta({
    title: 'Browse/RestoreFilters',
    component: RestoreFilters,
    tags: ['autodocs'],
  });

  const TWO: DeletedFilter[] = [
    { id: 4, name: 'Sheets for dnd5e', query: 'system=dnd5e&tag=sheets', deletedAt: '2026-11-29T20:15:00.000Z' },
    { id: 2, name: 'Saved Filter 2', query: 'q=dice', deletedAt: '2026-11-29T09:40:00.000Z' },
  ];

  const EIGHT: DeletedFilter[] = Array.from({ length: 8 }, (_, n) => ({
    id: n + 1,
    name: `Saved Filter ${String(n + 1)}`,
    query: '',
    deletedAt: '2026-11-29T20:15:00.000Z',
  }));

  const restored = fn();
</script>

<Story
  name="Filters to restore"
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Restore…' }));
    const dialog = await canvas.findByRole('dialog', { name: 'Restore a deleted filter' });
    await expect(dialog).toHaveTextContent('Filters deleted in the last day can be restored.');
    const items = dialog.querySelectorAll('li');
    await expect(items).toHaveLength(2);
    await expect(items[0]).toHaveTextContent('Sheets for dnd5e');
    await expect(items[0]).toHaveTextContent(/Deleted .*2026/);
    // Each is restored by its own button.
    await userEvent.click(canvas.getByRole('button', { name: 'Restore Saved Filter 2' }));
    await expect(restored).toHaveBeenCalledWith(expect.objectContaining({ id: 2, name: 'Saved Filter 2' }));
    // Closed by its own button.
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }));
    await expect(dialog).not.toHaveAttribute('open');
  }}>
  {#snippet template()}
    <RestoreFrame deleted={TWO} onRestore={restored} />
  {/snippet}
</Story>

<Story
  name="Many to restore"
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Restore…' }));
    const dialog = await canvas.findByRole('dialog', { name: 'Restore a deleted filter' });
    // Five show; the list scrolls to the rest, which the keyboard reaches too.
    const list = dialog.querySelector('ul');
    if (!(list instanceof HTMLElement)) throw new Error('No list');
    const items = list.querySelectorAll('li');
    await expect(items).toHaveLength(8);
    // Measured once the dialog shows: waited for.
    await waitFor(() =>
      expect(Math.round(list.getBoundingClientRect().bottom)).toBe(
        Math.round(items[4]?.getBoundingClientRect().bottom ?? 0),
      ),
    );
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    items[7]?.querySelector('button')?.focus();
    await expect(list.scrollTop).toBeGreaterThan(0);
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }));
  }}>
  {#snippet template()}
    <RestoreFrame deleted={EIGHT} onRestore={restored} />
  {/snippet}
</Story>

<Story
  name="None to restore"
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Restore…' }));
    const dialog = await canvas.findByRole('dialog', { name: 'Restore a deleted filter' });
    await expect(dialog).toHaveTextContent('No filters were deleted in the last day.');
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }));
  }}>
  {#snippet template()}
    <RestoreFrame deleted={[]} onRestore={restored} />
  {/snippet}
</Story>
