<!--
  Two panes that share the space they are given, side by side (`columns`) or one above the other (`rows`), with a
  splitter between them that the user drags, or moves from the keyboard, to share it otherwise: the parts of an
  application's workspace. Nested, they make more. Without a first pane, the second has it all, with no splitter, as
  while what goes in the first is not shown, such as what is only for those signed in. With a `storageKey`, the share is
  remembered in this browser.
-->
<script lang="ts">
  import { onMount } from 'svelte';

  import { isNumber, recall, remember } from './remembered.js';
  import Splitter from './Splitter.svelte';

  import type { Snippet } from 'svelte';

  interface Props {
    /** `columns`, side by side, or `rows`, one above the other. */
    direction: 'columns' | 'rows';
    /** The first pane's share of the space, from 0 to 1. */
    share?: number;
    /** The least and most the first pane may have. */
    min?: number;
    max?: number;
    /** What the splitter does, for assistive technology, such as "Resize the projects". */
    label: string;
    /** Where this browser remembers the share; none, and nothing is remembered. */
    storageKey?: string | undefined;
    /** The first pane: left, or above; none, and the second has all the space. */
    first?: Snippet | undefined;
    /** The second pane: right, or below. */
    second: Snippet;
  }

  let { direction, share = $bindable(0.5), min = 0.15, max = 0.85, label, storageKey, first, second }: Props = $props();

  const firstId = $props.id();
  /** Whether what was remembered has been read: until then nothing is written, so it is not overwritten. */
  let recalled = $state(false);

  onMount(() => {
    const kept = storageKey === undefined ? undefined : recall(`${storageKey}:share`, isNumber);
    if (kept !== undefined) share = Math.min(max, Math.max(min, kept));
    recalled = true;
  });

  $effect(() => {
    if (recalled && storageKey !== undefined) remember(`${storageKey}:share`, share);
  });
</script>

<div class={['panes', direction]}>
  {#if first !== undefined}
    <div class="pane" id={firstId} style:flex-basis="{share * 100}%">{@render first()}</div>
    <Splitter
      orientation={direction === 'columns' ? 'vertical' : 'horizontal'}
      scale="share"
      sizes="before"
      value={share}
      {min}
      {max}
      {label}
      controls={firstId}
      onChange={(size: number) => {
        share = size;
      }} />
  {/if}
  <div class={['pane', 'rest']}>{@render second()}</div>
</div>

<style>
  .panes {
    display: flex;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  .rows {
    flex-direction: column;
  }

  .pane {
    flex: none;
    min-width: 0;
    min-height: 0;
    overflow: auto;
  }

  .rest {
    flex: 1;
  }
</style>
