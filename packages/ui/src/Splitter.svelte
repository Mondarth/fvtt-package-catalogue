<!--
  A handle between two parts of a layout that resizes them, by dragging it or from the keyboard, as the ARIA window
  splitter pattern has it: the arrow keys move it a step (a bigger one with Shift), and Home and End to its limits. It
  sizes the part before it (left or above) or after it (right or below), in one of two scales: a share of the element
  it is in, so that panels keep their shares as the window is resized, or pixels, so that a drawer keeps its width.
-->
<script lang="ts">
  interface Props {
    /** `vertical` between parts side by side, resizing their widths; `horizontal` between parts one above the other. */
    orientation: 'vertical' | 'horizontal';
    /** The size of the part it sizes: a share of the element it is in, from 0 to 1, or pixels. */
    value: number;
    /** Which scale the value is in. */
    scale: 'share' | 'pixels';
    /** Whether the part it sizes is the one before it or the one after it. */
    sizes: 'before' | 'after';
    min: number;
    max: number;
    /** What it resizes, for assistive technology, such as "Resize the filters". */
    label: string;
    /** The id of the part it sizes, for assistive technology. */
    controls?: string | undefined;
    onChange: (value: number) => void;
  }

  let { orientation, value, scale, sizes, min, max, label, controls, onChange }: Props = $props();

  /** How far an arrow key moves it, in each scale; Shift moves it four times as far. */
  const STEPS = { share: 0.02, pixels: 16 } as const;

  let dragging = $state(false);

  /**
   * Keep a value within the limits.
   * @param size - The value
   * @returns The value, within them
   */
  const clamp = (size: number): number => Math.min(max, Math.max(min, size));

  /**
   * The size a pointer at a point gives the part it sizes, in its scale.
   * @param event - The pointer, on the handle
   * @returns The size, or `undefined` if the element it is in has no size, as while it is hidden
   */
  function sizeAt(event: PointerEvent & { currentTarget: HTMLElement }): number | undefined {
    const handle = event.currentTarget;
    const rect = (handle.parentElement ?? handle).getBoundingClientRect();
    const [at, start, size] =
      orientation === 'vertical' ? [event.clientX, rect.left, rect.width] : [event.clientY, rect.top, rect.height];
    if (size <= 0) return undefined;
    const before = at - start;
    const pixels = sizes === 'before' ? before : size - before;
    return scale === 'pixels' ? pixels : pixels / size;
  }

  /**
   * Follow the pointer while it drags the handle.
   * @param event - The pointer
   */
  function onPointerMove(event: PointerEvent & { currentTarget: HTMLElement }): void {
    if (!dragging) return;
    const size = sizeAt(event);
    if (size !== undefined) onChange(clamp(size));
  }

  /**
   * Move the handle from the keyboard.
   * @param event - The key
   */
  function onKeydown(event: KeyboardEvent): void {
    const [less, more] = orientation === 'vertical' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    // Moving the handle towards the end grows the part before it, and shrinks the one after it.
    const grow = sizes === 'before' ? more : less;
    const shrink = sizes === 'before' ? less : more;
    const step = STEPS[scale] * (event.shiftKey ? 4 : 1);
    let next: number | undefined;
    if (event.key === grow) next = value + step;
    else if (event.key === shrink) next = value - step;
    else if (event.key === 'Home') next = min;
    else if (event.key === 'End') next = max;
    if (next === undefined) return;
    event.preventDefault();
    onChange(clamp(next));
  }

  /** The value as assistive technology reads it: a percentage for a share, pixels for pixels. */
  const spoken = (size: number) => Math.round(scale === 'share' ? size * 100 : size);
</script>

<!--
  A focusable separator is a widget, as the ARIA window splitter pattern has it, though Svelte counts the role as static.
-->
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class={['splitter', orientation, { dragging }]}
  role="separator"
  tabindex="0"
  aria-label={label}
  aria-controls={controls}
  aria-orientation={orientation}
  aria-valuenow={spoken(value)}
  aria-valuemin={spoken(min)}
  aria-valuemax={spoken(max)}
  onkeydown={onKeydown}
  onpointerdown={event => {
    event.preventDefault();
    dragging = true;
    // Captured, the handle follows the pointer off it; a pointer the browser does not know of drags it while over it.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Dragging goes on without the capture.
    }
  }}
  onpointermove={onPointerMove}
  onpointerup={() => {
    // The capture ends with the pointer's release.
    dragging = false;
  }}
  onpointercancel={() => {
    dragging = false;
  }}>
</div>

<style>
  /* A thin rule, with room around it to take the pointer; it shows the accent while hovered, focused or dragged. */
  .splitter {
    position: relative;
    flex: none;
    background: var(--mdr-color-border);
    touch-action: none;
  }

  .splitter::after {
    content: '';
    position: absolute;
    inset: calc(-1 * var(--mdr-space-1));
  }

  .splitter:hover,
  .splitter.dragging {
    background: var(--mdr-color-accent);
  }

  .splitter:focus-visible {
    background: var(--mdr-color-accent);
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  .vertical {
    width: var(--mdr-border-width-rule);
    cursor: col-resize;
  }

  .horizontal {
    height: var(--mdr-border-width-rule);
    cursor: row-resize;
  }
</style>
