<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent, waitFor } from 'storybook/test';

  import SplitterFrame from '../tests/support/SplitterFrame.svelte';
  import Splitter from './Splitter.svelte';

  /**
   * The handle `DrawerLayout` and `SplitPanes` resize with, as the ARIA window splitter pattern has it: dragged, or from
   * the keyboard (the arrow keys, Shift for a bigger step, Home and End to its limits). It sizes the part before it or
   * after it, as a share of what it is in, or in pixels.
   */
  const { Story } = defineMeta({ title: 'Layout/Splitter', component: Splitter, tags: ['autodocs'] });

  /**
   * A pointer event on an element, at a point down the window.
   * @param element - Where
   * @param type - Which event
   * @param clientY - How far down
   */
  function point(element: Element, type: string, clientY: number): void {
    element.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: 10, clientY }),
    );
  }
</script>

<Story
  name="Sizing the part after it"
  play={async ({ canvas, canvasElement }) => {
    const splitter = canvas.getByRole('separator', { name: 'Resize the part below' });
    await expect(splitter).toHaveAttribute('aria-orientation', 'horizontal');
    await expect(splitter).toHaveAttribute('aria-valuenow', '40');
    await expect(splitter).toHaveAttribute('aria-valuemin', '20');
    // Up grows the part below it, down shrinks it.
    splitter.focus();
    await userEvent.keyboard('{ArrowUp}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '42');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '38');
    // Dragged to a quarter of the way down, the part below has three quarters, as much as it may.
    const frame = canvasElement.querySelector('[data-testid="below"]')?.parentElement;
    const top = frame?.getBoundingClientRect().top ?? 0;
    point(splitter, 'pointerdown', top + 100);
    point(splitter, 'pointermove', top + 50);
    await waitFor(() => expect(splitter).toHaveAttribute('aria-valuenow', '75'));
    point(splitter, 'pointerup', top + 50);
  }}>
  {#snippet template()}
    <SplitterFrame height={200} />
  {/snippet}
</Story>

<Story
  name="In nothing"
  play={async ({ canvas }) => {
    // In something of no size, as while it is hidden, dragging changes nothing.
    const splitter = canvas.getByRole('separator', { name: 'Resize the part below' });
    point(splitter, 'pointerdown', 10);
    point(splitter, 'pointermove', 50);
    await expect(splitter).toHaveAttribute('aria-valuenow', '40');
    point(splitter, 'pointerup', 50);
  }}>
  {#snippet template()}
    <SplitterFrame height={0} />
  {/snippet}
</Story>
