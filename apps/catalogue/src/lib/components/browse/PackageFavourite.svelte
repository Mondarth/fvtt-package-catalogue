<!--
  A heart, for a subscriber: pressed, it makes the package one of their favourites, or takes it back, the heart filled
  while it is one. Their favourites are listed in their own part of the catalogue.
-->
<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';

  interface Props {
    /** The package's title, for the button's name. */
    title: string;
    /** Whether it is one of their favourites. */
    favourite: boolean;
    /** Makes it a favourite, or takes it back. */
    onToggle: () => void;
  }

  let { title, favourite, onToggle }: Props = $props();
</script>

<button
  type="button"
  class="favourite"
  aria-pressed={favourite}
  aria-label={m.favourite_toggle({ title })}
  onclick={() => {
    onToggle();
  }}>
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M8 13.8S1.8 10 1.8 5.9A3.1 3.1 0 0 1 8 4.4a3.1 3.1 0 0 1 6.2 1.5C14.2 10 8 13.8 8 13.8z"
      fill={favourite ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="1.2"
      stroke-linejoin="round" />
  </svg>
</button>

<style>
  .favourite {
    display: inline-grid;
    place-items: center;
    padding: var(--mdr-space-1) var(--mdr-space-2);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text);
    cursor: pointer;
  }

  .favourite[aria-pressed='true'] {
    color: var(--mdr-color-danger);
  }

  .favourite:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }
</style>
