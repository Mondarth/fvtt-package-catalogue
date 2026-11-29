<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import Workspace from '../tests/support/Workspace.svelte';

  /**
   * An application's workspace, as the catalogue lays it out: the frame filling the window (`AppShell` with `fill`),
   * the drawer's toggle at the top bar's start (`TopBar`'s `start`), the drawer of search and filters
   * (`DrawerLayout`), and beside it the workspace in two panes (`SplitPanes`): the user's projects above, for those
   * signed in alone, and the catalogue below.
   */
  const { Story } = defineMeta({
    title: 'Layout/Workspace',
    component: Workspace,
    parameters: { layout: 'fullscreen' },
  });
</script>

<Story
  name="Signed out"
  args={{ signedIn: false }}
  play={async ({ canvas }) => {
    const main = canvas.getByRole('main');
    // The page fills the window below the header, and the drawer and the catalogue fill it.
    await expect(Math.round(main.getBoundingClientRect().bottom)).toBe(window.innerHeight);
    await expect(canvas.getByRole('complementary', { name: 'Search and filters' })).toBeVisible();
    await expect(canvas.getByRole('region', { name: 'The catalogue' })).toBeVisible();
    // The toggle is the top bar's first control, and hides the drawer.
    const toggle = canvas.getByRole('button', { name: 'Search and filters' });
    await expect(canvas.getByRole('navigation', { name: 'Workspace' }).firstElementChild).toContainElement(toggle);
    await userEvent.click(toggle);
    await expect(canvas.getByRole('complementary', { hidden: true })).not.toBeVisible();
    // No projects, and nothing to resize between them and the catalogue.
    await expect(canvas.queryByRole('region', { name: 'Your projects' })).toBeNull();
  }} />

<Story
  name="Signed in"
  args={{ signedIn: true }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('region', { name: 'Your projects' })).toBeVisible();
    await expect(canvas.getByRole('separator', { name: 'Resize the projects' })).toHaveAttribute('aria-valuenow', '35');
  }} />
