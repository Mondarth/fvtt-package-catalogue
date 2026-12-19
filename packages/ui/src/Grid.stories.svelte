<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect } from 'storybook/test';

  import Card from './Card.svelte';
  import Grid from './Grid.svelte';

  /**
   * Pieces side by side, as many to a row as there is room for, such as Cards. How many fit is set by the room the grid
   * has, not the window's, so that a grid in a narrow column has as few to a row as on a phone. Columns are given for
   * four widths, as mystmd's `{grid} 1 2 3 4` gives them: under 36rem, from 36rem, from 48rem, and from 64rem.
   */
  const { Story } = defineMeta({
    title: 'Layout/Grid',
    component: Grid,
    tags: ['autodocs'],
  });

  const CARDS = [
    { title: 'Installing', words: 'Add the browser extension, then the module in each world.' },
    { title: 'Plans', words: 'Install, update and remove packages in an order that keeps every world working.' },
    { title: 'Pinning', words: 'Keep a package at the version you have.' },
    { title: 'Help', words: 'Where to ask questions and report problems.' },
  ];

  /**
   * How many columns a grid sets out.
   * @param canvasElement - The story's element
   * @returns The count
   */
  function columnsIn(canvasElement: HTMLElement): number {
    const grid = canvasElement.querySelector<HTMLElement>('.grid');
    return grid === null ? 0 : getComputedStyle(grid).gridTemplateColumns.split(' ').length;
  }

  /**
   * The space between each row's cards and the next row's, which must be the grid's gap: a card that overflows its row
   * makes it less, or overlaps the next.
   * @param canvasElement - The story's element
   * @returns The gaps, in pixels, rounded
   */
  function rowGapsIn(canvasElement: HTMLElement): number[] {
    const tops = new Map<number, number>();
    for (const card of canvasElement.querySelectorAll<HTMLElement>('.card')) {
      const { top, bottom } = card.getBoundingClientRect();
      tops.set(Math.round(top), Math.max(tops.get(Math.round(top)) ?? 0, bottom));
    }
    const rows = [...tops.entries()].sort(([a], [b]) => a - b);
    return rows.slice(1).map(([top], i) => Math.round(top - (rows[i]?.[1] ?? top)));
  }
</script>

<Story
  name="Cards, in a wide place"
  play={async ({ canvasElement }) => {
    // 70rem across: from 64rem, the widest columns.
    await expect(columnsIn(canvasElement)).toBe(4);
  }}>
  {#snippet template()}
    <div style:width="70rem">
      <Grid columns={[1, 2, 3, 4]}>
        {#each CARDS as card (card.title)}<Card title={card.title}><p>{card.words}</p></Card>{/each}
      </Grid>
    </div>
  {/snippet}
</Story>

<Story
  name="Cards, in a narrow column"
  play={async ({ canvasElement }) => {
    // 20rem across, as a phone or a narrow column: one to a row, whatever the window.
    await expect(columnsIn(canvasElement)).toBe(1);
    // Each card within its row: the rows a gap apart, as the columns are.
    await expect(rowGapsIn(canvasElement)).toEqual([16, 16, 16]);
  }}>
  {#snippet template()}
    <div style:width="20rem">
      <Grid columns={[1, 2, 3, 4]}>
        {#each CARDS as card (card.title)}<Card title={card.title}><p>{card.words}</p></Card>{/each}
      </Grid>
    </div>
  {/snippet}
</Story>

<Story
  name="Fewer widths given"
  play={async ({ canvasElement }) => {
    // Two widths given, 1 and 2: from 36rem it is 2, and the wider widths take 2 too.
    await expect(columnsIn(canvasElement)).toBe(2);
    await expect(rowGapsIn(canvasElement)).toEqual([16]);
  }}>
  {#snippet template()}
    <div style:width="50rem">
      <Grid columns={[1, 2]}>
        {#each CARDS as card (card.title)}<Card title={card.title}><p>{card.words}</p></Card>{/each}
      </Grid>
    </div>
  {/snippet}
</Story>

<Story
  name="One number for every width"
  play={async ({ canvasElement }) => {
    await expect(columnsIn(canvasElement)).toBe(2);
  }}>
  {#snippet template()}
    <div style:width="20rem">
      <Grid columns={2}>
        {#each CARDS.slice(0, 2) as card (card.title)}<Card title={card.title}><p>{card.words}</p></Card>{/each}
      </Grid>
    </div>
  {/snippet}
</Story>

<Story
  name="Its own columns"
  play={async ({ canvasElement }) => {
    // None given: one under 36rem, two from 36rem, three from 48rem and wider.
    await expect(columnsIn(canvasElement)).toBe(3);
  }}>
  {#snippet template()}
    <div style:width="70rem">
      <Grid>
        {#each CARDS.slice(0, 3) as card (card.title)}<Card title={card.title}><p>{card.words}</p></Card>{/each}
      </Grid>
    </div>
  {/snippet}
</Story>
