<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent, waitFor } from 'storybook/test';

  import SplitPanes from './SplitPanes.svelte';

  /**
   * Two panes that share the space they are given, side by side (`columns`) or one above the other (`rows`), with a
   * splitter between them: the parts of an application's workspace, nested for more. Without a first pane, as while
   * what goes in it is only for those signed in, the second has it all. With a `storageKey`, the share is remembered in
   * the browser.
   */
  const { Story } = defineMeta({
    title: 'Layout/SplitPanes',
    component: SplitPanes,
    tags: ['autodocs'],
    args: { direction: 'rows', label: 'Resize the projects' },
  });

  /** A pane's height or width, as it shows. */
  const sizeOf = (element: Element | null | undefined, side: 'height' | 'width') =>
    Math.round(element?.getBoundingClientRect()[side] ?? 0);
</script>

{#snippet panes(
  args: { direction?: string | undefined; label?: string | undefined; storageKey?: string | undefined },
  withFirst: boolean,
)}
  <div style:height="400px" style:width="600px" style:border="1px solid var(--mdr-color-border)">
    <SplitPanes
      direction={args.direction === 'columns' ? 'columns' : 'rows'}
      label={String(args.label)}
      storageKey={typeof args.storageKey === 'string' ? args.storageKey : undefined}
      first={withFirst ? firstPane : undefined}>
      {#snippet second()}<p data-testid="second">The catalogue's list.</p>{/snippet}
    </SplitPanes>
  </div>
{/snippet}

{#snippet firstPane()}<p data-testid="first">Projects.</p>{/snippet}

<Story
  name="One above the other"
  play={async ({ canvas, canvasElement }) => {
    const splitter = canvas.getByRole('separator', { name: 'Resize the projects' });
    const first = canvas.getByTestId('first').parentElement;
    await expect(splitter).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(splitter).toHaveAttribute('aria-controls', first?.id);
    await expect(splitter).toHaveAttribute('aria-valuenow', '50');
    await expect(sizeOf(first, 'height')).toBe(200);
    // Down gives the first pane more, as much as it may at End, the least at Home.
    splitter.focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '52');
    await userEvent.keyboard('{End}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '85');
    await userEvent.keyboard('{Home}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '15');
    await waitFor(() => expect(sizeOf(first, 'height')).toBe(60));
    // The second pane has what is left.
    await expect(
      sizeOf(canvasElement.querySelector('[data-testid="second"]')?.parentElement, 'height'),
    ).toBeGreaterThan(330);
  }}>
  {#snippet template(args)}
    {@render panes(args, true)}
  {/snippet}
</Story>

<Story
  name="Side by side"
  args={{ direction: 'columns', label: 'Resize the details' }}
  play={async ({ canvas }) => {
    const splitter = canvas.getByRole('separator', { name: 'Resize the details' });
    await expect(splitter).toHaveAttribute('aria-orientation', 'vertical');
    splitter.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '52');
    await waitFor(() => expect(sizeOf(canvas.getByTestId('first').parentElement, 'width')).toBe(312));
  }}>
  {#snippet template(args)}
    {@render panes(args, true)}
  {/snippet}
</Story>

<Story
  name="The second alone"
  play={async ({ canvas }) => {
    // Without a first pane, as for someone signed out, the list has all the space, and there is nothing to resize.
    await expect(canvas.queryByRole('separator')).toBeNull();
    await expect(sizeOf(canvas.getByTestId('second').parentElement, 'height')).toBeGreaterThan(395);
  }}>
  {#snippet template(args)}
    {@render panes(args, false)}
  {/snippet}
</Story>

<Story
  name="Remembered"
  args={{ storageKey: 'story-panes' }}
  beforeEach={() => {
    localStorage.setItem('mdr:story-panes:share', '0.3');
    return () => {
      localStorage.removeItem('mdr:story-panes:share');
    };
  }}
  play={async ({ canvas }) => {
    const splitter = canvas.getByRole('separator', { name: 'Resize the projects' });
    await expect(splitter).toHaveAttribute('aria-valuenow', '30');
    splitter.focus();
    await userEvent.keyboard('{ArrowDown}');
    await waitFor(() => expect(localStorage.getItem('mdr:story-panes:share')).toBe('0.32'));
  }}>
  {#snippet template(args)}
    {@render panes(args, true)}
  {/snippet}
</Story>
