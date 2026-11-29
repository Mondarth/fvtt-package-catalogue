<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import BrowseWorkspace from '../../../../tests/support/BrowseWorkspace.svelte';

  /**
   * The catalogue's web app, as it will replace the home page, for a visitor who is not signed in: the search and
   * filters in the drawer, and the packages that meet them beside it, on sample data.
   */
  const { Story } = defineMeta({
    title: 'Browse/Workspace',
    component: BrowseWorkspace,
    parameters: { layout: 'fullscreen' },
  });
</script>

<Story
  name="Signed out"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('search', { name: 'Search the catalogue' })).toBeVisible();
    await expect(canvas.getByRole('region', { name: 'Packages' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'Tidy 5e Sheets' }));
    await expect(await canvas.findByRole('region', { name: 'Tidy 5e Sheets 10.1.0' })).toBeVisible();
  }} />
