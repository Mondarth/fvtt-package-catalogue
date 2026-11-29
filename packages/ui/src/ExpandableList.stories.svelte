<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent, waitFor } from 'storybook/test';

  import ExpandableList from './ExpandableList.svelte';

  /**
   * A list that shows its first few entries, and the rest on asking, by the light bar below them, which stays to show
   * fewer again: a long list of filters, say, that would push what comes after it off the screen. Its entries'
   * controls, hidden, are still sent with their form.
   */
  const { Story } = defineMeta({
    title: 'Data/ExpandableList',
    component: ExpandableList,
    tags: ['autodocs'],
  });

  const TAGS = ['Content', 'Tools', 'No AI', 'Sheets', 'Automation', 'Combat', 'Dice', 'Chat'];
  const key = (tag: string) => tag;
  const labels = { moreLabel: `Show all ${String(TAGS.length)} tags`, lessLabel: 'Show fewer tags' };
</script>

{#snippet tag(name: string)}
  <label><input type="checkbox" name="tag" value={name} /> {name}</label>
{/snippet}

<Story
  name="Collapsed"
  play={async ({ canvas, canvasElement }) => {
    const bar = canvas.getByRole('button', { name: 'Show all 8 tags' });
    await expect(bar).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(5);
    // The bar shows the rest, and stays, to show fewer again.
    await userEvent.click(bar);
    await expect(bar).toHaveAttribute('aria-expanded', 'true');
    await expect(bar).toHaveAccessibleName('Show fewer tags');
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(8);
    await expect(bar).toHaveAttribute('aria-controls', canvasElement.querySelector('ul')?.id);
    await userEvent.click(bar);
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(5);
  }}>
  {#snippet template()}
    <div style:width="240px">
      <ExpandableList items={TAGS} {key} {...labels} label="Tags" item={tag} />
    </div>
  {/snippet}
</Story>

<Story
  name="Hidden, and still sent"
  play={async ({ canvas, canvasElement }) => {
    // A control among the entries hidden is sent with its form, as it was set.
    const form = canvasElement.querySelector('form');
    if (form === null) throw new Error('No form');
    await expect(new FormData(form).getAll('tag')).toEqual(['Dice']);
    await expect(canvas.queryByRole('checkbox', { name: 'Dice' })).toBeNull();
  }}>
  {#snippet template()}
    <form style:width="240px">
      <ExpandableList items={TAGS} {key} shown={3} {...labels} item={checkedDice} />
    </form>
  {/snippet}
</Story>

{#snippet checkedDice(name: string)}
  <label><input type="checkbox" name="tag" value={name} checked={name === 'Dice'} /> {name}</label>
{/snippet}

<Story
  name="Opened from the start"
  play={async ({ canvas }) => {
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(8);
    await expect(canvas.getByRole('button', { name: 'Show fewer tags' })).toHaveAttribute('aria-expanded', 'true');
  }}>
  {#snippet template()}
    <div style:width="240px">
      <ExpandableList items={TAGS} {key} open {...labels} item={tag} />
    </div>
  {/snippet}
</Story>

<Story
  name="Scrolling"
  play={async ({ canvas }) => {
    // Made scrollable, every entry is there: collapsed, the list is as tall as its first three, and scrolls to the rest.
    const list = canvas.getByRole('list');
    const third = canvas.getByRole('checkbox', { name: 'No AI' }).closest('li');
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(8);
    await expect(Math.round(list.getBoundingClientRect().bottom)).toBe(
      Math.round(third?.getBoundingClientRect().bottom ?? 0),
    );
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    // The keyboard reaches the rest, scrolling to them.
    canvas.getByRole('checkbox', { name: 'Chat' }).focus();
    await expect(list.scrollTop).toBeGreaterThan(0);
    // In full, it grows, but no taller than it may, and still scrolls.
    const collapsed = list.getBoundingClientRect().height;
    await userEvent.click(canvas.getByRole('button', { name: 'Show all 8 tags' }));
    await waitFor(() => expect(list.getBoundingClientRect().height).toBeGreaterThan(collapsed));
    await expect(list.getBoundingClientRect().height).toBeLessThanOrEqual(144);
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  }}>
  {#snippet template()}
    <div style:width="240px">
      <ExpandableList items={TAGS} {key} shown={3} scrollable maxHeight="9rem" {...labels} item={tag} />
    </div>
  {/snippet}
</Story>

<Story
  name="Short"
  play={async ({ canvas }) => {
    // As short as it shows, it has no bar.
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(3);
    await expect(canvas.queryByRole('button')).toBeNull();
  }}>
  {#snippet template()}
    <div style:width="240px">
      <ExpandableList items={TAGS.slice(0, 3)} {key} {...labels} item={tag} />
    </div>
  {/snippet}
</Story>
