<!--
  A warning beside what it is about: a triangle with `!`, which, pointed at, focused or pressed, shows its callout, what
  is wrong. The callout describes the mark for a screen reader, so the warning is heard where it is seen. Escape hides
  it again.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** What the mark is called, such as "Warning", in the application's words. */
    label: string;
    /** What is wrong. */
    children: Snippet;
  }

  let { label, children }: Props = $props();

  const id = $props.id();
  /** Whether it was pressed open, as on a touch screen, where nothing is pointed at. */
  let open = $state(false);
</script>

<span class="warning-mark">
  <button
    type="button"
    class="mark"
    aria-label={label}
    aria-describedby="{id}-callout"
    aria-expanded={open}
    onclick={() => {
      open = !open;
    }}
    onkeydown={event => {
      if (event.key === 'Escape') open = false;
    }}
    onblur={() => {
      open = false;
    }}>
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 3 2 20h20z M12 10v4 M12 17h.01"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round" />
    </svg>
  </button>
  <span class="callout" class:open id="{id}-callout" role="tooltip">{@render children()}</span>
</span>

<style>
  .warning-mark {
    position: relative;
    display: inline-flex;
    vertical-align: middle;
  }

  .mark {
    display: inline-grid;
    place-items: center;
    padding: var(--mdr-space-1);
    border: var(--mdr-border-width-thin) solid transparent;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-warning);
    cursor: help;
  }

  .mark:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  /* Above what it is about, from its start, over what is around it; hidden until wanted. */
  .callout {
    position: absolute;
    inset-block-end: calc(100% + var(--mdr-space-1));
    inset-inline-start: 0;
    z-index: 10;
    width: max-content;
    max-width: min(20rem, 80vw);
    padding: var(--mdr-space-2) var(--mdr-space-3);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-warning);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-surface);
    color: var(--mdr-color-text);
    font-size: var(--mdr-font-size-small);
    font-weight: var(--mdr-font-weight-regular);
    white-space: normal;
    visibility: hidden;
  }

  .mark:hover + .callout,
  .mark:focus-visible + .callout,
  .callout.open {
    visibility: visible;
  }
</style>
