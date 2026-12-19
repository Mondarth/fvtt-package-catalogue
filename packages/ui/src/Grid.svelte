<!--
  A grid: pieces side by side, as many to a row as there is room for, such as Cards. How many fit is set by the room
  the grid has, not the window's (a container query), so that a grid in a narrow column, as a documentation page's,
  has as few to a row as on a phone. Its columns are given for four widths, as mystmd's `{grid} 1 2 3 4` gives them:
  under the breakpoint `breakpoint.sm` (36rem), from it, from `breakpoint.md` (48rem), and from `breakpoint.lg` (64rem):
  the design tokens' breakpoints (Foundations/Spacing). Each piece is as tall as the tallest in its row.

  Its columns at each width are its own custom properties, `--mdr-grid-columns-xs` to `--mdr-grid-columns-lg`, set on
  it from `columns`: internal, not for a page to set.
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
  <div
    class="grid"
    style:--mdr-grid-columns-xs={at[0]}
    style:--mdr-grid-columns-sm={at[1]}
    style:--mdr-grid-columns-md={at[2]}
    style:--mdr-grid-columns-lg={at[3]}>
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
    grid-template-columns: repeat(var(--mdr-grid-columns-xs), minmax(0, 1fr));
    gap: var(--mdr-space-4);
  }

  /* The design tokens' breakpoints, written out, as a query cannot take a custom property: breakpoint.sm, .md and .lg
     (tests/foundations.test.ts holds them to the tokens). */
  @container (min-width: 36rem) {
    .grid {
      grid-template-columns: repeat(var(--mdr-grid-columns-sm), minmax(0, 1fr));
    }
  }

  @container (min-width: 48rem) {
    .grid {
      grid-template-columns: repeat(var(--mdr-grid-columns-md), minmax(0, 1fr));
    }
  }

  @container (min-width: 64rem) {
    .grid {
      grid-template-columns: repeat(var(--mdr-grid-columns-lg), minmax(0, 1fr));
    }
  }
</style>
