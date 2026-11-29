<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent, waitFor } from 'storybook/test';

  import ToastFrame from '../tests/support/ToastFrame.svelte';
  import Toast from './Toast.svelte';

  /**
   * A brief message at the foot of the window, for what was just done, with an action, such as undoing it: announced
   * as a status, and gone by itself after a few seconds unless the pointer or the focus is on it.
   */
  const { Story } = defineMeta({
    title: 'Feedback/Toast',
    component: Toast,
    tags: ['autodocs'],
    args: { open: true, message: 'Saved Filter 2 deleted', dismissLabel: 'Dismiss' },
  });

  const undone = fn();
</script>

<Story
  name="Undo"
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('Saved Filter 2 deleted');
    // Its action is taken, and it goes.
    await userEvent.click(canvas.getByRole('button', { name: 'Undo' }));
    await expect(undone).toHaveBeenCalledTimes(1);
    await expect(canvas.getByRole('status')).toHaveTextContent('');
    // Dismissed, it goes without its action.
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
    await userEvent.click(canvas.getByRole('button', { name: 'Dismiss' }));
    await expect(canvas.getByRole('status')).toHaveTextContent('');
    await expect(undone).toHaveBeenCalledTimes(1);
  }}>
  {#snippet template()}
    <ToastFrame {undone} />
  {/snippet}
</Story>

<Story
  name="Gone by itself"
  play={async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
    const status = canvas.getByRole('status');
    await expect(status).toHaveTextContent('Saved Filter 2 deleted');
    // Kept while the pointer is on it, then gone once it leaves.
    await userEvent.hover(canvas.getByRole('button', { name: 'Undo' }));
    await new Promise(resolve => setTimeout(resolve, 400));
    await expect(status).toHaveTextContent('Saved Filter 2 deleted');
    await userEvent.unhover(canvas.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(status).toHaveTextContent(''), { timeout: 2000 });
    // Kept while the focus is on it.
    await userEvent.click(canvas.getByRole('button', { name: 'Delete' }));
    canvas.getByRole('button', { name: 'Undo' }).focus();
    await new Promise(resolve => setTimeout(resolve, 400));
    await expect(status).toHaveTextContent('Saved Filter 2 deleted');
    canvas.getByRole('button', { name: 'Delete' }).focus();
    await waitFor(() => expect(status).toHaveTextContent(''), { timeout: 2000 });
  }}>
  {#snippet template()}
    <ToastFrame {undone} duration={200} />
  {/snippet}
</Story>

<Story
  name="A message alone"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Saved Filter 2 deleted');
    await expect(canvas.queryByRole('button', { name: 'Undo' })).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Dismiss' })).toBeVisible();
  }} />
