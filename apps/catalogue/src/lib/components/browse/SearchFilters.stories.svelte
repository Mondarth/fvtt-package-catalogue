<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, userEvent } from 'storybook/test';

  import { NO_FILTERS } from '#lib/browse.js';
  import { OPTIONS } from '../../../../tests/support/browse-samples.js';
  import SearchFilters from './SearchFilters.svelte';

  /**
   * The search and filters, in the catalogue's drawer: words to find, Foundry VTT's generations, a game system and its
   * versions, and the listing's tags. A plain form, sent by GET, its fields named as the page's URL names them, so a
   * search can be linked to and works without JavaScript.
   */
  const { Story } = defineMeta({
    title: 'Browse/SearchFilters',
    component: SearchFilters,
    tags: ['autodocs'],
    args: { filters: NO_FILTERS, options: OPTIONS },
  });

  /**
   * What the form would send, as the page's query.
   * @param form - The form
   */
  const sent = (form: HTMLFormElement) =>
    new URLSearchParams(
      [...new FormData(form)].map(([key, value]) => [key, typeof value === 'string' ? value : value.name]),
    ).toString();
</script>

<Story
  name="Nothing chosen"
  play={async ({ canvas }) => {
    const form = canvas.getByRole('search', { name: 'Search the catalogue' });
    if (!(form instanceof HTMLFormElement)) throw new Error('No form');
    await expect(form).toHaveAttribute('method', 'get');
    await expect(sent(form)).toBe('q=&core-min=&core-max=&system=&system-min=&system-max=&tag-match=any');
    // Each filter, chosen, is sent as the URL names it.
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'dice');
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'From' }), '12');
    await userEvent.type(canvas.getByRole('combobox', { name: 'System' }), 'dnd5e');
    await userEvent.click(canvas.getByRole('checkbox', { name: /Dice/ }));
    await userEvent.click(canvas.getByRole('checkbox', { name: /Sheets/ }));
    await userEvent.click(canvas.getByRole('radio', { name: 'All of them' }));
    await expect(sent(form)).toBe(
      'q=dice&core-min=12&core-max=&system=dnd5e&system-min=&system-max=&tag-match=all&tag=sheets&tag=dice',
    );
    await expect(canvas.getByRole('link', { name: 'Clear all' })).toHaveAttribute('href', '/');
  }} />

<Story
  name="Filters set"
  args={{
    filters: {
      query: 'sheet',
      coreMin: '12',
      coreMax: '13',
      system: 'dnd5e',
      systemMin: '5.0.0',
      systemMax: '5.2.4',
      tags: ['sheets'],
      tagMatch: 'all',
    },
  }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('sheet');
    const [coreMin, coreMax] = canvas.getAllByRole('combobox', { name: /From|To/ });
    await expect(coreMin).toHaveValue('12');
    await expect(coreMax).toHaveValue('13');
    await expect(canvas.getByRole('checkbox', { name: /Sheets/ })).toBeChecked();
    await expect(canvas.getByRole('checkbox', { name: /Dice/ })).not.toBeChecked();
    await expect(canvas.getByRole('group', { name: 'Match' })).toBeVisible();
    await expect(canvas.getByRole('radio', { name: 'All of them' })).toBeChecked();
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeEnabled();
  }} />

<Story
  name="Versions reversed"
  play={async ({ canvas }) => {
    // "To" older than "From" says so at "To", and the form cannot be sent until it is put right.
    const [coreMin, coreMax] = canvas.getAllByRole('combobox', { name: /^(From|To)$/ });
    if (coreMin === undefined || coreMax === undefined) throw new Error('No versions');
    await userEvent.selectOptions(coreMin, '13');
    await userEvent.selectOptions(coreMax, '11');
    await expect(canvas.getByRole('alert')).toHaveTextContent('Choose a version no older than “From”.');
    await expect(coreMax).toHaveAttribute('aria-invalid', 'true');
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeDisabled();
    await userEvent.selectOptions(coreMax, '14');
    await expect(canvas.queryByRole('alert')).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeEnabled();
  }} />

<Story
  name="No tags"
  args={{ options: { ...OPTIONS, tags: [] } }}
  play={async ({ canvas }) => {
    await expect(canvas.queryByRole('group', { name: 'Tags' })).toBeNull();
  }} />
