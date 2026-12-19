<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import Card from './Card.svelte';

  /**
   * A short piece set apart on a surface, among others like it in a Grid: its title, what it holds, and a header and
   * footer if it has them. Given a link, the whole card leads there, through its title: one link, named by the title,
   * which the keyboard reaches once, the card outlined when it is focused. Its title is strong text, or a heading at the
   * level the page's headings call for (`level`).
   */
  const { Story } = defineMeta({
    title: 'Content/Card',
    component: Card,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Plain"
  play={async ({ canvas }) => {
    await expect(canvas.getByText('Plans')).toBeVisible();
    await expect(canvas.queryByRole('heading')).toBeNull();
    await expect(canvas.queryByRole('link')).toBeNull();
  }}>
  {#snippet template()}
    <div style:max-width="20rem">
      <Card title="Plans">
        <p>Install, update and remove packages in the order that keeps every world working.</p>
      </Card>
    </div>
  {/snippet}
</Story>

<Story
  name="With a header and a footer"
  play={async ({ canvas }) => {
    await expect(canvas.getByText('Guide')).toBeVisible();
    await expect(canvas.getByText('Updated 19 December 2026')).toBeVisible();
  }}>
  {#snippet template()}
    <div style:max-width="20rem">
      <Card title="Pinning a version">
        {#snippet header()}Guide{/snippet}
        <p>Keep a package at the version you have, while EMMA plans everything else around it.</p>
        {#snippet footer()}Updated 19 December 2026{/snippet}
      </Card>
    </div>
  {/snippet}
</Story>

<Story
  name="Linked"
  play={async ({ canvas }) => {
    // One link, named by the title, which the whole card leads through.
    const links = canvas.getAllByRole('link');
    await expect(links).toHaveLength(2);
    await expect(canvas.getByRole('link', { name: 'Installing EMMA' })).toHaveAttribute('href', '#installing');
    // A link of its own within the card stays reachable.
    await expect(canvas.getByRole('link', { name: 'the module' })).toHaveAttribute('href', '#module');
  }}>
  {#snippet template()}
    <div style:max-width="20rem">
      <Card title="Installing EMMA" href="#installing">
        <p>Add the browser extension, then <a href="#module">the module</a> in each world.</p>
      </Card>
    </div>
  {/snippet}
</Story>

<Story
  name="As a heading"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { level: 3, name: 'Settings' })).toBeVisible();
  }}>
  {#snippet template()}
    <div style:max-width="20rem">
      <Card title="Settings" level={3}>
        <p>What EMMA checks, and how it tells you.</p>
      </Card>
    </div>
  {/snippet}
</Story>
