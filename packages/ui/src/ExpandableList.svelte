<!--
  A list that shows its first few entries, and the rest on asking: below them, a light bar with a caret, a button,
  shows the whole list, and stays, to show the first few again. A short list has no bar. The entries hidden are only
  hidden: in a form, their controls are still sent. What the bar says to a screen reader is the application's, in its
  own words, such as "Show all 21 tags". Made `scrollable`, every entry is in the list, which scrolls: collapsed, it is
  as tall as its first few entries, the rest scrolled to; shown in full, it grows no taller than `maxHeight`, so that
  showing them never pushes what comes after it out of sight. Its entries should then hold what the keyboard reaches,
  such as a form's controls, so that the keyboard can scroll it too.
-->
<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';

  interface Props {
    /** The entries, in order. */
    items: readonly T[];
    /** An entry's key, unique among them. */
    key: (item: T) => string;
    /** How many show while it is collapsed. */
    shown?: number;
    /** Whether the whole list shows. */
    open?: boolean;
    /** What the bar says while it would show the rest, such as "Show all 21 tags". */
    moreLabel: string;
    /** What the bar says while it would show fewer, such as "Show fewer tags". */
    lessLabel: string;
    /** Whether the list scrolls: collapsed, within its first few entries' height; in full, within `maxHeight`. */
    scrollable?: boolean;
    /** How tall a scrollable list grows, as a CSS length. */
    maxHeight?: string;
    /** What the list is, for assistive technology, if what is around it does not say. */
    label?: string | undefined;
    /** An entry. */
    item: Snippet<[T]>;
  }

  let {
    items,
    key,
    shown = 5,
    open = $bindable(false),
    scrollable = false,
    maxHeight = '16rem',
    moreLabel,
    lessLabel,
    label,
    item,
  }: Props = $props();

  const listId = $props.id();
  const barLabel = $derived(open ? lessLabel : moreLabel);

  let list: HTMLUListElement | undefined = $state();
  /** How tall the first few entries are, in pixels, which a scrollable list is while collapsed. */
  let collapsedHeight: number | undefined = $state();

  $effect(() => {
    // Measured again as the entries, how many show, or their sizes, as with the list's width, change.
    const count = Math.min(shown, items.length);
    if (!scrollable || list === undefined) return;
    const element = list;
    const measure = () => {
      const last = element.children[count - 1];
      collapsedHeight = last instanceof HTMLElement ? last.offsetTop + last.offsetHeight : undefined;
    };
    measure();
    // The entries measured, not the list: its height is what is set from them, and watching what one sets loops.
    const observer = new ResizeObserver(measure);
    for (const entry of [...element.children].slice(0, count)) observer.observe(entry);
    return () => {
      observer.disconnect();
    };
  });

  /** How tall the list may grow, if it scrolls. */
  const height = $derived(
    !scrollable ? undefined : open || collapsedHeight === undefined ? maxHeight : `${String(collapsedHeight)}px`,
  );
</script>

<div class="expandable">
  <ul id={listId} class={['items', { scrollable }]} style:max-height={height} aria-label={label} bind:this={list}>
    {#each items as entry, index (key(entry))}
      <!-- Scrollable, every entry is there, scrolled to; else those past the first few are hidden until asked for. -->
      <li hidden={!scrollable && !open && index >= shown}>{@render item(entry)}</li>
    {/each}
  </ul>
  {#if items.length > shown}
    <button
      type="button"
      class="bar"
      aria-controls={listId}
      aria-expanded={open}
      aria-label={barLabel}
      title={barLabel}
      onclick={() => {
        open = !open;
      }}>
      <svg class="caret" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path d="M3.5 6 8 10.5 12.5 6" fill="none" stroke="currentColor" stroke-width="1.75" />
      </svg>
    </button>
  {/if}
</div>

<style>
  .items {
    display: grid;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Its entries measured from its own top. */
  .scrollable {
    position: relative;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .items li[hidden] {
    display: none;
  }

  /* A light bar the list's width, its caret pointing to where the list goes: down to show more, up to show fewer. */
  .bar {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    margin-block-start: var(--mdr-space-1);
    padding: 0;
    border: none;
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-subtle);
    color: var(--mdr-color-text-muted);
    cursor: pointer;
  }

  .bar:hover {
    color: var(--mdr-color-text);
    background: var(--mdr-color-border);
  }

  .bar:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  .caret {
    transition: transform var(--mdr-duration-fast);
  }

  [aria-expanded='true'] .caret {
    transform: rotate(180deg);
  }

  @media (prefers-reduced-motion: reduce) {
    .caret {
      transition: none;
    }
  }
</style>
