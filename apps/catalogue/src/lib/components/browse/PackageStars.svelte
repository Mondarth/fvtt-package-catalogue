<!--
  A package's stars: how many users starred it, and a star. Signed in, it is a button that gives the package the
  user's star, or takes it back, the star filled while theirs is given. Signed out, it is a mark whose callout says to
  sign in to give one, the star filled.
-->
<script lang="ts">
  import { CalloutMark } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';

  interface Props {
    /** The package's title, for the button's name. */
    title: string;
    /** How many users starred it. */
    count: number;
    /** Whether the user signed in starred it; null for someone not signed in. */
    starred: boolean | null;
    /** Gives the user's star, or takes it back. */
    onToggle?: (() => void) | undefined;
  }

  let { title, count, starred, onToggle }: Props = $props();

  const shown = $derived(count.toLocaleString(getLocale()));
</script>

{#snippet star(filled: boolean)}
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M8 1.5l1.9 4.1 4.5.5-3.4 3 1 4.4L8 11.3l-4 2.2 1-4.4-3.4-3 4.5-.5z"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="1.2"
      stroke-linejoin="round" />
  </svg>
{/snippet}

{#if starred === null}
  <CalloutMark label={m.stars_count({ count: shown })}>
    {#snippet icon()}
      <span class="stars">{shown}{@render star(true)}</span>
    {/snippet}
    {m.stars_sign_in()}
  </CalloutMark>
{:else}
  <button
    type="button"
    class="stars toggle"
    aria-pressed={starred}
    aria-label={m.stars_toggle({ title, count: shown })}
    onclick={() => onToggle?.()}>
    {shown}{@render star(starred)}
  </button>
{/if}

<style>
  .stars {
    display: inline-flex;
    gap: var(--mdr-space-1);
    align-items: center;
    font-size: var(--mdr-font-size-small);
    font-variant-numeric: tabular-nums;
  }

  .toggle {
    padding: var(--mdr-space-1) var(--mdr-space-2);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text);
    cursor: pointer;
  }

  .toggle[aria-pressed='true'] {
    color: var(--mdr-color-accent);
  }

  .toggle:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }
</style>
