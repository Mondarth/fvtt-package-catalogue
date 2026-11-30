<!--
  What the user deleted in the last day, which can still be restored, in a dialog: their saved filters, or, in the
  words given, their projects. Each with when it was deleted, and a button that restores it, five showing, the list
  scrolling to the rest. With none, it says so.
-->
<script lang="ts" generics="T extends { readonly id: number; readonly name: string; readonly deletedAt: string }">
  import { Button, Dialog } from '@mondarth/ui';
  import { useDates } from '@mondarth/ui/dates';

  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';

  interface Props {
    /** Whether it is open. */
    open?: boolean;
    /** What was deleted, latest first: each with its id, its name, and when, as an ISO time. */
    deleted: readonly T[];
    /** Restores something deleted. */
    onRestore: (deleted: T) => void;
    /** Its title, introduction, and what it says with none, if not the saved filters'. */
    heading?: string;
    lede?: string;
    none?: string;
  }

  let {
    open = $bindable(false),
    deleted,
    onRestore,
    heading = m.restore_heading(),
    lede = m.restore_lede(),
    none = m.restore_none(),
  }: Props = $props();

  const dates = useDates(getLocale);

  /** How many show; the list scrolls to the rest. */
  const SHOWN = 5;

  let list: HTMLUListElement | null | undefined = $state();
  /** How tall the first few are, in pixels, which the list is no taller than. */
  let height: number | undefined = $state();

  $effect(() => {
    // Measured again as the filters, or their sizes, as with the dialog's width, change.
    const count = Math.min(SHOWN, deleted.length);
    // Gone, as when the filters are asked for again, there is nothing to measure.
    if (list === null || list === undefined || count === 0) return;
    const element = list;
    const measure = () => {
      const last = element.children[count - 1];
      height = last instanceof HTMLElement ? last.offsetTop + last.offsetHeight : undefined;
    };
    measure();
    // The entries watched, not the list: its height is set from them.
    const observer = new ResizeObserver(measure);
    for (const entry of [...element.children].slice(0, count)) observer.observe(entry);
    return () => {
      observer.disconnect();
    };
  });
</script>

<Dialog bind:open title={heading}>
  {#if deleted.length === 0}
    <p>{none}</p>
  {:else}
    <p class="lede">{lede}</p>
    <ul class="deleted" bind:this={list} style:max-height={height === undefined ? undefined : `${String(height)}px`}>
      {#each deleted as filter (filter.id)}
        <li>
          <span class="name">{filter.name}</span>
          <span class="when">{m.restore_deleted_at({ when: dates.dateTime(new Date(filter.deletedAt)) })}</span>
          <Button
            aria-label={m.restore_button_label({ name: filter.name })}
            onclick={() => {
              onRestore(filter);
            }}>
            {m.restore_button()}
          </Button>
        </li>
      {/each}
    </ul>
  {/if}
  {#snippet actions()}
    <Button
      onclick={() => {
        open = false;
      }}>
      {m.restore_close()}
    </Button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }

  .lede {
    margin-block-end: var(--mdr-space-3);
  }

  /* Its entries measured from its own top; past the first few, it scrolls. */
  .deleted {
    position: relative;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: grid;
    gap: var(--mdr-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .deleted li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 var(--mdr-space-3);
    align-items: center;
    padding: var(--mdr-space-2) var(--mdr-space-3);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-small);
  }

  .name {
    font-weight: var(--mdr-font-weight-strong);
  }

  .when {
    grid-row: 2;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  .deleted li :global(button) {
    grid-row: 1 / span 2;
    grid-column: 2;
  }
</style>
