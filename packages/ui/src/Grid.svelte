<!--
  A grid: pieces side by side, as many to a row as there is room for, such as Cards. How many fit is set by the room
  the grid has, not the window's (a container query), so that a grid in a narrow column, as a documentation page's,
  has as few to a row as on a phone. Its columns are given for four widths, as mystmd's `{grid} 1 2 3 4` gives them:
  under 36rem, from 36rem, from 48rem, and from 64rem. Each piece is as tall as the tallest in its row.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /**
     * How many to a row, at each width: one number for every width, or up to four, from the narrowest (under 36rem)
     * to the widest (from 64rem), each width without one taking the narrower's.
     */
    columns?: number | readonly number[];
    /** What it holds: its pieces, each a child of its own. */
    children: Snippet;
  }

  let { columns = [1, 2, 3], children }: Props = $props();

  /** Its columns at each of the four widths, each at least one. */
  const at = $derived.by(() => {
    const given = typeof columns === 'number' ? [columns] : columns;
    const widths: number[] = [];
    for (let i = 0; i < 4; i++) widths.push(Math.max(1, Math.floor(given[i] ?? widths[i - 1] ?? 1)));
    return widths;
  });
</script>

<div class="room">
  <div class="grid" style:--xs={at[0]} style:--sm={at[1]} style:--md={at[2]} style:--lg={at[3]}>
    {@render children()}
  </div>
</div>

<style>
  .room {
    margin-block: var(--mdr-space-4);
    container-type: inline-size;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(var(--xs), minmax(0, 1fr));
    gap: var(--mdr-space-4);
  }

  @container (min-width: 36rem) {
    .grid {
      grid-template-columns: repeat(var(--sm), minmax(0, 1fr));
    }
  }

  @container (min-width: 48rem) {
    .grid {
      grid-template-columns: repeat(var(--md), minmax(0, 1fr));
    }
  }

  @container (min-width: 64rem) {
    .grid {
      grid-template-columns: repeat(var(--lg), minmax(0, 1fr));
    }
  }
</style>
