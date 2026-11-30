<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

  import ProjectFrame from '../../../../tests/support/ProjectFrame.svelte';
  import { BASE } from '../../../../tests/support/project-samples.js';
  import ProjectPanel from './ProjectPanel.svelte';

  /**
   * The project open, above the catalogue's list: its name, and which of its setups is open, the base or one of its
   * hypotheticals, to change and save. Save keeps the changes, Revert goes back to what is kept. For someone whose
   * subscription lapsed, it is read-only, and says so.
   */
  const { Story } = defineMeta({ title: 'Projects/ProjectPanel', component: ProjectPanel, tags: ['autodocs'] });

  const saved = fn();
  const closed = fn();
</script>

<Story
  name="Its base"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent('Saturday table · Base');
    const save = canvas.getByRole('button', { name: 'Save' });
    const revert = canvas.getByRole('button', { name: 'Revert' });
    // Nothing changed, nothing to keep.
    await expect(save).toBeDisabled();
    await expect(revert).toBeDisabled();
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Foundry VTT' }), '14.360');
    await expect(canvas.getByRole('status')).toHaveTextContent('Not saved yet.');
    // Reverted, as it was kept.
    await userEvent.click(revert);
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toHaveValue('13.351');
    await expect(save).toBeDisabled();
    // Changed and kept.
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Foundry VTT' }), '14.360');
    await userEvent.click(save);
    await expect(saved).toHaveBeenCalledWith({ ...BASE, core: '14.360' });
    await expect(save).toBeDisabled();
    await expect(canvas.queryByRole('status')).toBeNull();
    await userEvent.click(canvas.getByRole('button', { name: 'Close' }));
    await expect(closed).toHaveBeenCalledTimes(1);
  }}>
  {#snippet template()}
    <ProjectFrame setup={BASE} {saved} {closed} />
  {/snippet}
</Story>

<Story
  name="A hypothetical"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent('Saturday table · Up to 14');
  }}>
  {#snippet template()}
    <ProjectFrame setup={{ ...BASE, core: '14.360' }} hypothetical="Up to 14" {saved} {closed} />
  {/snippet}
</Story>

<Story
  name="Read-only"
  play={async ({ canvas }) => {
    // A lapsed subscriber's: shown, said to be read-only, with nothing to keep.
    await expect(canvas.getByRole('note')).toHaveTextContent(
      'Your subscription has lapsed: this project is read-only.',
    );
    await expect(canvas.queryByRole('button', { name: 'Save' })).toBeNull();
    await expect(canvas.getByRole('combobox', { name: 'Foundry VTT' })).toBeDisabled();
    await expect(canvas.getByRole('button', { name: 'Close' })).toBeEnabled();
  }}>
  {#snippet template()}
    <ProjectFrame setup={BASE} readonly {saved} {closed} />
  {/snippet}
</Story>
