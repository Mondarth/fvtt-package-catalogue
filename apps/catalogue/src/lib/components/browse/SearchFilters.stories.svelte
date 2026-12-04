<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { expect, fn, userEvent } from 'storybook/test';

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
  name="Applied as it was"
  args={{ filters: { ...NO_FILTERS, query: 'dice', sort: 'stars' }, onSearch: fn() }}
  play={async ({ canvas, args }) => {
    // Applied, and applied again with nothing changed: each a search, as the page's URL writes it, so that what changed
    // since, such as a package starred, is shown.
    const apply = canvas.getByRole('button', { name: 'Apply' });
    await userEvent.click(apply);
    await userEvent.click(apply);
    await expect(args.onSearch).toHaveBeenCalledTimes(2);
    await expect(args.onSearch).toHaveBeenLastCalledWith('q=dice&sort=stars');
  }} />

<Story
  name="Nothing chosen"
  play={async ({ canvas }) => {
    const form = canvas.getByRole('search', { name: 'Search the catalogue' });
    if (!(form instanceof HTMLFormElement)) throw new Error('No form');
    await expect(form).toHaveAttribute('method', 'get');
    await expect(sent(form)).toBe(
      'q=&type=all&sort=relevance&core-min=&core-max=&system=&system-min=&system-max=&tag-match=any',
    );
    // Each filter, chosen, is sent as the URL names it.
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'dice');
    await userEvent.click(canvas.getByRole('radio', { name: 'Modules' }));
    // A generation is offered; a build of one may be typed instead.
    const coreMin = canvas.getByRole('combobox', { name: 'From' });
    await expect(coreMin).toHaveAttribute('placeholder', 'Any');
    const offered = document.getElementById(coreMin.getAttribute('list') ?? '')?.querySelectorAll('option');
    await expect([...(offered ?? [])].map(option => option.value)).toEqual(['14', '13', '12', '11', '10']);
    await userEvent.type(coreMin, '12.343');
    await userEvent.type(canvas.getByRole('combobox', { name: 'System' }), 'dnd5e');
    // The list is as tall as five tags, scrolling to the rest; the bar below it shows more at once.
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(8);
    await userEvent.click(canvas.getByRole('button', { name: 'Show all 8 tags' }));
    await userEvent.click(canvas.getByRole('checkbox', { name: /Dice/ }));
    await userEvent.click(canvas.getByRole('checkbox', { name: /Sheets/ }));
    await userEvent.click(canvas.getByRole('radio', { name: 'All of them' }));
    await expect(sent(form)).toBe(
      'q=dice&type=module&sort=relevance&core-min=12.343&core-max=&system=dnd5e&system-min=&system-max=&tag-match=all&tag=sheets&tag=dice',
    );
    await expect(canvas.getByRole('link', { name: 'Clear all' })).toHaveAttribute('href', '/');
  }} />

<Story
  name="Filters set"
  args={{
    filters: {
      query: 'sheet',
      type: 'system',
      coreMin: '12',
      coreMax: '13',
      system: 'dnd5e',
      systemMin: '5.0.0',
      systemMax: '5.2.4',
      tags: ['sheets'],
      tagMatch: 'all',
      sort: 'stars',
    },
  }}
  play={async ({ canvas }) => {
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('sheet');
    await expect(canvas.getByRole('radio', { name: 'Game systems' })).toBeChecked();
    await expect(canvas.getByRole('radio', { name: 'Most starred' })).toBeChecked();
    const [coreMin, coreMax] = canvas.getAllByRole('combobox', { name: /From|To/ });
    await expect(coreMin).toHaveValue('12');
    await expect(coreMax).toHaveValue('13');
    await expect(canvas.getByRole('checkbox', { name: /Sheets/ })).toBeChecked();
    await expect(canvas.getByRole('checkbox', { name: /Content/ })).not.toBeChecked();
    // Those chosen show without asking: the list is collapsed.
    await expect(canvas.getByRole('button', { name: 'Show all 8 tags' })).toHaveAttribute('aria-expanded', 'false');
    await expect(canvas.getByRole('group', { name: 'Match' })).toBeVisible();
    await expect(canvas.getByRole('radio', { name: 'All of them' })).toBeChecked();
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeEnabled();
  }} />

<Story
  name="Versions not right"
  play={async ({ canvas }) => {
    // "To" older than "From" says so at "To", and the form cannot be sent until it is put right.
    const coreMin = canvas.getByRole('combobox', { name: 'From' });
    const coreMax = canvas.getByRole('combobox', { name: 'To' });
    const apply = canvas.getByRole('button', { name: 'Apply' });
    await userEvent.type(coreMin, '13.351');
    await userEvent.type(coreMax, '13.300');
    await expect(canvas.getByRole('alert')).toHaveTextContent('Make it no older than “From”.');
    await expect(coreMax).toHaveAttribute('aria-invalid', 'true');
    await expect(apply).toBeDisabled();
    // A generation is all its builds: 13.351 to 13 is a range.
    await userEvent.clear(coreMax);
    await userEvent.type(coreMax, '13');
    await expect(canvas.queryByRole('alert')).toBeNull();
    await expect(apply).toBeEnabled();
    // What is no version says so where it was entered.
    await userEvent.clear(coreMin);
    await userEvent.type(coreMin, 'v13');
    await expect(canvas.getByRole('alert')).toHaveTextContent(
      'Enter a generation, such as 13, or a build, such as 13.351.',
    );
    await expect(coreMin).toHaveAttribute('aria-invalid', 'true');
    await expect(apply).toBeDisabled();
  }} />

<Story
  name="A tag chosen past those shown"
  args={{ filters: { ...NO_FILTERS, tags: ['dice'] } }}
  play={async ({ canvas }) => {
    // Chosen, it would be hidden: the whole list shows, so that it is seen.
    await expect(canvas.getByRole('checkbox', { name: /Dice/ })).toBeChecked();
    await expect(canvas.getByRole('button', { name: 'Show fewer tags' })).toHaveAttribute('aria-expanded', 'true');
  }} />

<Story
  name="No tags"
  args={{ options: { ...OPTIONS, tags: [] } }}
  play={async ({ canvas }) => {
    await expect(canvas.queryByRole('group', { name: 'Tags' })).toBeNull();
  }} />

<Story
  name="Saving, signed out"
  play={async ({ canvas }) => {
    // Saving is for someone signed in, and says so.
    const save = canvas.getByRole('button', { name: 'Save' });
    await expect(save).toBeDisabled();
    await expect(save).toHaveAccessibleDescription('Sign in to save filters.');
  }} />

<Story
  name="Saving what is entered"
  args={{ onSave: fn() }}
  play={async ({ canvas, args }) => {
    // What is entered is saved, applied or not, as the page writes its URL.
    await expect(canvas.queryByText('Sign in to save filters.')).toBeNull();
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'dice');
    await userEvent.click(canvas.getByRole('radio', { name: 'Modules' }));
    await userEvent.click(canvas.getByRole('checkbox', { name: /Sheets/ }));
    await userEvent.click(canvas.getByRole('button', { name: 'Save' }));
    await expect(args.onSave).toHaveBeenCalledWith('q=dice&type=module&tag=sheets');
    // As Apply, not while a version entered is wrong.
    await userEvent.type(canvas.getByRole('combobox', { name: 'From' }), 'v13');
    await expect(canvas.getByRole('button', { name: 'Save' })).toBeDisabled();
  }} />

<Story
  name="Cleared, as entered"
  play={async ({ canvas }) => {
    // What is entered, though not applied, as when only saved, is cleared too: the page's URL may not change.
    const search = canvas.getByRole('searchbox', { name: 'Search' });
    await userEvent.type(search, 'dice');
    const clear = canvas.getByRole('link', { name: 'Clear all' });
    // Kept on the page here: the story has no catalogue to go to.
    clear.addEventListener('click', event => {
      event.preventDefault();
    });
    await userEvent.click(clear);
    await expect(canvas.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  }} />

<Story
  name="In a short drawer"
  play={async ({ canvas, canvasElement }) => {
    // Every tag shown, in a drawer too short for them: the last is still reached, never under the buttons.
    await userEvent.click(canvas.getByRole('button', { name: /^Show all/ }));
    const checkboxes = canvas.getAllByRole('checkbox');
    for (const last of checkboxes.slice(-2)) {
      const label = last.closest('label');
      if (label === null) throw new Error('No label');
      label.scrollIntoView({ block: 'nearest' });
      const box = label.getBoundingClientRect();
      const at = canvasElement.ownerDocument.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      await expect(label.contains(at)).toBe(true);
    }
    // The buttons are in sight all the while.
    await expect(canvas.getByRole('button', { name: 'Apply' })).toBeVisible();
  }}>
  {#snippet template(args)}
    <div style="height:320px;display:flex;flex-direction:column;overflow:auto">
      <SearchFilters {...args} />
    </div>
  {/snippet}
</Story>
