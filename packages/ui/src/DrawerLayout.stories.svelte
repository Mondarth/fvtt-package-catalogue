<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent, waitFor } from 'storybook/test';

  import DrawerFrame from '../tests/support/DrawerFrame.svelte';
  import DrawerLayout from './DrawerLayout.svelte';

  /**
   * A drawer at the start of a layout, beside its content, filling the height it is given: what works on the content,
   * such as search and filters. Its splitter resizes it, dragged or from the keyboard (the arrow keys, Shift for a
   * bigger step, Home and End); a `DrawerToggle`, in the top bar, shows and hides it. Where the layout is narrow, as on
   * a phone, it lies over the content, starting closed, and Escape or a click beside it closes it. With a `storageKey`
   * its width and whether it is open are remembered in the browser.
   */
  const { Story } = defineMeta({
    title: 'Layout/DrawerLayout',
    component: DrawerLayout,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
  });

  /** The drawer's width, as it shows. */
  const widthOf = (canvasElement: HTMLElement) =>
    Math.round(canvasElement.querySelector('aside')?.getBoundingClientRect().width ?? 0);

  /**
   * A pointer event on an element, at a point across the window.
   * @param element - Where
   * @param type - Which event
   * @param clientX - How far across
   */
  function point(element: Element, type: string, clientX: number): void {
    element.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, clientX, clientY: 10 }),
    );
  }

  const remembered = (open: boolean, width: number) => () => {
    localStorage.setItem('mdr:story-drawer:open', JSON.stringify(open));
    localStorage.setItem('mdr:story-drawer:width', JSON.stringify(width));
    return () => {
      localStorage.removeItem('mdr:story-drawer:open');
      localStorage.removeItem('mdr:story-drawer:width');
    };
  };
</script>

<Story
  name="Beside the content"
  play={async ({ canvas, canvasElement }) => {
    const drawer = canvas.getByRole('complementary', { name: 'Search and filters' });
    const toggle = canvas.getByRole('button', { name: 'Search and filters' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAttribute('aria-controls', 'filters');
    await expect(widthOf(canvasElement)).toBe(320);
    // The splitter, from the keyboard: a step, a bigger one with Shift, then to its limits.
    const splitter = canvas.getByRole('separator', { name: 'Resize the search and filters' });
    await expect(splitter).toHaveAttribute('aria-controls', 'filters');
    await expect(splitter).toHaveAttribute('aria-valuenow', '320');
    splitter.focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect(widthOf(canvasElement)).toBe(336);
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}');
    await expect(widthOf(canvasElement)).toBe(272);
    await userEvent.keyboard('{Home}');
    await expect(splitter).toHaveAttribute('aria-valuenow', '240');
    await userEvent.keyboard('{End}');
    await expect(splitter).toHaveAttribute('aria-valuemax', '560');
    await expect(widthOf(canvasElement)).toBe(560);
    // Keys it does not use pass by.
    await userEvent.keyboard('{ArrowUp}{Escape}');
    await expect(widthOf(canvasElement)).toBe(560);
    await expect(drawer).toBeVisible();
    // Dragged: it follows the pointer only while held, within its limits.
    const left = drawer.getBoundingClientRect().left;
    point(splitter, 'pointermove', left + 300);
    await waitFor(() => expect(widthOf(canvasElement)).toBe(560));
    point(splitter, 'pointerdown', left + 560);
    point(splitter, 'pointermove', left + 400);
    await waitFor(() => expect(widthOf(canvasElement)).toBe(400));
    point(splitter, 'pointermove', left + 100);
    await waitFor(() => expect(widthOf(canvasElement)).toBe(240));
    point(splitter, 'pointerup', left + 100);
    point(splitter, 'pointermove', left + 500);
    await waitFor(() => expect(widthOf(canvasElement)).toBe(240));
    point(splitter, 'pointerdown', left + 240);
    point(splitter, 'pointercancel', left + 240);
    point(splitter, 'pointermove', left + 500);
    await waitFor(() => expect(widthOf(canvasElement)).toBe(240));
    // Its toggle hides it, and the splitter with it, and shows it again.
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(drawer).not.toBeVisible();
    await expect(canvas.queryByRole('separator')).toBeNull();
    await userEvent.click(toggle);
    await expect(drawer).toBeVisible();
    // Escape beside the content leaves it open: it lies over nothing.
    drawer.focus();
    await userEvent.keyboard('{Escape}');
    await expect(drawer).toBeVisible();
  }}>
  {#snippet template()}
    <DrawerFrame width={900} />
  {/snippet}
</Story>

<Story
  name="Over the content, when narrow"
  play={async ({ canvas, canvasElement }) => {
    const toggle = canvas.getByRole('button', { name: 'Search and filters' });
    const drawer = canvas.getByRole('complementary', { hidden: true });
    // Narrow, it starts closed, as it would hide the content.
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(drawer).not.toBeVisible();
    await userEvent.click(toggle);
    await expect(drawer).toBeVisible();
    // It lies over the content, with no splitter, takes the focus, and Escape closes it, the focus back on its toggle.
    await expect(canvas.queryByRole('separator')).toBeNull();
    await expect(getComputedStyle(drawer).position).toBe('absolute');
    await waitFor(() => expect(drawer).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await expect(drawer).not.toBeVisible();
    await expect(toggle).toHaveFocus();
    // A click beside it closes it too.
    await userEvent.click(toggle);
    const backdrop = canvasElement.querySelector('.backdrop');
    if (!(backdrop instanceof HTMLElement)) throw new Error('No backdrop');
    await userEvent.click(backdrop);
    await waitFor(() => expect(drawer).not.toBeVisible());
  }}>
  {#snippet template()}
    <DrawerFrame width={600} />
  {/snippet}
</Story>

<Story
  name="Remembered"
  beforeEach={remembered(false, 400)}
  play={async ({ canvas, canvasElement }) => {
    // Left closed, at 400 pixels: it starts so, and opens at that width.
    const toggle = canvas.getByRole('button', { name: 'Search and filters' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    await expect(widthOf(canvasElement)).toBe(400);
    // What changes is remembered.
    canvas.getByRole('separator').focus();
    await userEvent.keyboard('{ArrowRight}');
    await waitFor(() => expect(localStorage.getItem('mdr:story-drawer:width')).toBe('416'));
    await expect(localStorage.getItem('mdr:story-drawer:open')).toBe('true');
  }}>
  {#snippet template()}
    <DrawerFrame width={900} storageKey="story-drawer" />
  {/snippet}
</Story>

<Story
  name="Remembered open, when narrow"
  beforeEach={remembered(true, 9000)}
  play={async ({ canvas, canvasElement }) => {
    // Left open, it stays open even narrow; a width remembered beyond its limits is kept within them.
    await expect(canvas.getByRole('button', { name: 'Search and filters' })).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByRole('complementary')).toBeVisible();
    await expect(canvasElement.querySelector('aside')?.style.width).toBe('560px');
  }}>
  {#snippet template()}
    <DrawerFrame width={600} storageKey="story-drawer" />
  {/snippet}
</Story>
