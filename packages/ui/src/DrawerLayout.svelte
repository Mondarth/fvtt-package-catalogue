<!--
  A drawer at the start of a layout, beside its content, filling the height it is given: the drawer holds what works on
  the content, such as filters, and the content fills the rest. The drawer is resized by its splitter, dragged or from
  the keyboard, and shown or hidden by a `DrawerToggle` (in the top bar), which names it by its `id`.

  Where the layout itself is narrow, as on a phone, the drawer lies over the content instead of beside it, starting
  closed: opened, it takes the focus, and Escape, or a click beside it, closes it, the focus going back to its toggle. With a `storageKey`, the
  width and whether it is open are remembered in this browser.
-->
<script lang="ts">
  import { onMount } from 'svelte';

  import { isBoolean, isNumber, recall, remember } from './remembered.js';
  import Splitter from './Splitter.svelte';

  import type { Snippet } from 'svelte';

  interface Props {
    /** The drawer's id, which its toggle controls. */
    id: string;
    /** What the drawer is, as a landmark, such as "Search and filters". */
    label: string;
    /** What its splitter does, for assistive technology, such as "Resize the search and filters". */
    resizeLabel: string;
    /** Whether it is showing. */
    open?: boolean;
    /** Its width, in pixels. */
    width?: number;
    minWidth?: number;
    maxWidth?: number;
    /** Below this width of the layout, in pixels, the drawer lies over the content. */
    overlayBelow?: number;
    /** Where this browser remembers its width and whether it is open; none, and nothing is remembered. */
    storageKey?: string | undefined;
    /** The drawer's own content. */
    drawer: Snippet;
    /** The content beside it. */
    children: Snippet;
  }

  let {
    id,
    label,
    resizeLabel,
    open = $bindable(true),
    width = $bindable(320),
    minWidth = 240,
    maxWidth = 560,
    overlayBelow = 768,
    storageKey,
    drawer,
    children,
  }: Props = $props();

  let layout: HTMLDivElement | undefined = $state();
  let aside: HTMLElement | undefined = $state();
  /** Whether the layout is narrow, so the drawer lies over the content. */
  let narrow = $state(false);
  /** Whether what was remembered has been read: until then nothing is written, so it is not overwritten. */
  let recalled = $state(false);

  onMount(() => {
    const keptOpen = storageKey === undefined ? undefined : recall(`${storageKey}:open`, isBoolean);
    const keptWidth = storageKey === undefined ? undefined : recall(`${storageKey}:width`, isNumber);
    if (keptWidth !== undefined) width = Math.min(maxWidth, Math.max(minWidth, keptWidth));
    const measure = () => {
      narrow = (layout?.clientWidth ?? 0) < overlayBelow;
    };
    measure();
    // Narrow, it starts closed, as it would hide the content, unless it was left open.
    open = keptOpen ?? (narrow ? false : open);
    recalled = true;
    const observer = new ResizeObserver(measure);
    if (layout !== undefined) observer.observe(layout);
    return () => {
      observer.disconnect();
    };
  });

  /** Whether it was open, so that opening it over the content can be told from its being open as the page loads. */
  let wasOpen: boolean | undefined;
  $effect(() => {
    // Opened over the content, it takes the focus, so that the keyboard is in it, and Escape reaches it; it runs
    // after the mount, so that it is first open, or not, as it was left.
    if (open && wasOpen === false && narrow) aside?.focus();
    wasOpen = open;
  });

  $effect(() => {
    if (!recalled || storageKey === undefined) return;
    remember(`${storageKey}:open`, open);
    remember(`${storageKey}:width`, width);
  });

  /** Close the drawer, giving the focus back to its toggle. */
  function close(): void {
    open = false;
    document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(id)}"]`)?.focus();
  }
</script>

<svelte:window
  onkeydown={(event: KeyboardEvent) => {
    // Over the content, Escape closes it, wherever the focus is.
    if (open && narrow && event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }} />

<div class={['layout', { narrow }]} bind:this={layout}>
  <aside {id} class="drawer" aria-label={label} tabindex="-1" bind:this={aside} hidden={!open} style:width="{width}px">
    {@render drawer()}
  </aside>
  {#if open && !narrow}
    <Splitter
      orientation="vertical"
      scale="pixels"
      sizes="before"
      value={width}
      min={minWidth}
      max={maxWidth}
      label={resizeLabel}
      controls={id}
      onChange={(size: number) => {
        width = size;
      }} />
  {/if}
  {#if open && narrow}
    <!-- A click beside the drawer closes it, as Escape does from the keyboard. -->
    <div class="backdrop" aria-hidden="true" onclick={close}></div>
  {/if}
  <div class="content">{@render children()}</div>
</div>

<style>
  .layout {
    position: relative;
    display: flex;
    height: 100%;
    min-height: 0;
  }

  .drawer {
    flex: none;
    box-sizing: border-box;
    overflow: auto;
    background: var(--mdr-color-surface);
  }

  .drawer:focus {
    outline: none;
  }

  .drawer[hidden] {
    display: none;
  }

  .content {
    flex: 1;
    min-width: 0;
    overflow: auto;
  }

  /* Narrow, it lies over the content, no wider than the layout, with the content dimmed behind it. */
  .narrow .drawer {
    position: absolute;
    z-index: 2;
    inset-block: 0;
    inset-inline-start: 0;
    max-width: 85%;
    border-inline-end: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  .backdrop {
    position: absolute;
    z-index: 1;
    inset: 0;
    background: var(--mdr-color-text);
    opacity: 0.3;
  }
</style>
