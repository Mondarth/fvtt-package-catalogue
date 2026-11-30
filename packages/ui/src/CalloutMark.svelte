<!--
  A mark beside what it is about, which, pointed at, focused or pressed, shows its callout: what it means. The callout
  describes the mark for a screen reader, so it is heard where it is seen. Escape hides it again. Its icon is the
  application's, in its tone's colour: a warning's, or a quieter note's.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** What the mark is called, such as "Warning", in the application's words. */
    label: string;
    /** Its colour, by what it means: a warning, or a note, muted. */
    tone?: 'warning' | 'note';
    /** Its icon, drawn in its tone's colour (`currentColor`), hidden from screen readers. */
    icon: Snippet;
    /** What it means. */
    children: Snippet;
  }

  let { label, tone = 'note', icon, children }: Props = $props();

  const id = $props.id();
  /** Whether it was pressed open, as on a touch screen, where nothing is pointed at. */
  let open = $state(false);
</script>

<span class="callout-mark">
  <button
    type="button"
    class={['mark', tone]}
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
    {@render icon()}
  </button>
  <span class={['callout', tone, { open }]} id="{id}-callout" role="tooltip">{@render children()}</span>
</span>

<style>
  .callout-mark {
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
    color: var(--mdr-color-text-muted);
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
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-surface);
    color: var(--mdr-color-text);
    font-size: var(--mdr-font-size-small);
    font-weight: var(--mdr-font-weight-regular);
    white-space: normal;
    visibility: hidden;
  }

  /* A warning's mark and callout in the warning's colour. */
  .mark.warning {
    color: var(--mdr-color-warning);
  }

  .callout.warning {
    border-color: var(--mdr-color-warning);
  }

  .mark:hover + .callout,
  .mark:focus-visible + .callout,
  .callout.open {
    visibility: visible;
  }
</style>
