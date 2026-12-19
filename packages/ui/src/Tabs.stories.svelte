<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import Tabs from './Tabs.svelte';

  /**
   * Views of one place, one shown at a time: the same step for each tool, or the same code in each language. The arrow
   * keys move between the tabs, Home and End to the first and last, and the tab moved to shows at once. Until it runs
   * in the browser, every panel shows under its tab's label, so that a page rendered on the server reads in full; a
   * documentation page, which runs no Svelte, gets the same behaviour from `enhanceTabs` (`@mondarth/ui/tabs`).
   */
  const { Story } = defineMeta({
    title: 'Content/Tabs',
    component: Tabs,
    tags: ['autodocs'],
  });

  interface Tool {
    readonly id: string;
    readonly name: string;
    readonly command: string;
  }

  const TOOLS: readonly Tool[] = [
    { id: 'pnpm', name: 'pnpm', command: 'pnpm add @mondarth/ui' },
    { id: 'npm', name: 'npm', command: 'npm install @mondarth/ui' },
    { id: 'yarn', name: 'Yarn', command: 'yarn add @mondarth/ui' },
  ];
</script>

<Story
  name="Install commands"
  play={async ({ canvas }) => {
    const tabs = canvas.getAllByRole('tab');
    await expect(tabs).toHaveLength(3);
    await expect(canvas.getByRole('tablist', { name: 'Package manager' })).toBeVisible();
    // The first is shown, and the one the keyboard reaches; the others' panels are hidden.
    await expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('pnpm add @mondarth/ui');
    await userEvent.click(canvas.getByRole('tab', { name: 'npm' }));
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('npm install @mondarth/ui');
    await expect(tabs[1]).toHaveAttribute('tabindex', '0');
    await expect(tabs[0]).toHaveAttribute('tabindex', '-1');
  }}>
  {#snippet template()}
    <Tabs tabs={TOOLS} key={(tool: Tool) => tool.id} label={(tool: Tool) => tool.name} name="Package manager">
      {#snippet panel(tool: Tool)}<pre><code>{tool.command}</code></pre>{/snippet}
    </Tabs>
  {/snippet}
</Story>

<Story
  name="With the keyboard"
  play={async ({ canvas }) => {
    const pnpm = canvas.getByRole('tab', { name: 'pnpm' });
    const npm = canvas.getByRole('tab', { name: 'npm' });
    const yarn = canvas.getByRole('tab', { name: 'Yarn' });
    pnpm.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(npm).toHaveFocus();
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('npm install');
    await userEvent.keyboard('{End}');
    await expect(yarn).toHaveFocus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(pnpm).toHaveFocus();
    await userEvent.keyboard('{ArrowLeft}');
    await expect(yarn).toHaveFocus();
    await userEvent.keyboard('{Home}');
    await expect(pnpm).toHaveFocus();
    // A key that moves nothing leaves the tab where it is.
    await userEvent.keyboard('a');
    await expect(pnpm).toHaveFocus();
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('pnpm add');
  }}>
  {#snippet template()}
    <Tabs tabs={TOOLS} key={(tool: Tool) => tool.id} label={(tool: Tool) => tool.name} name="Package manager">
      {#snippet panel(tool: Tool)}<pre><code>{tool.command}</code></pre>{/snippet}
    </Tabs>
  {/snippet}
</Story>

<Story
  name="One chosen to start with"
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('tab', { name: 'Yarn' })).toHaveAttribute('aria-selected', 'true');
    await expect(canvas.getByRole('tabpanel')).toHaveTextContent('yarn add');
  }}>
  {#snippet template()}
    <Tabs
      tabs={TOOLS}
      key={(tool: Tool) => tool.id}
      label={(tool: Tool) => tool.name}
      selected="yarn"
      name="Package manager">
      {#snippet panel(tool: Tool)}<pre><code>{tool.command}</code></pre>{/snippet}
    </Tabs>
  {/snippet}
</Story>
