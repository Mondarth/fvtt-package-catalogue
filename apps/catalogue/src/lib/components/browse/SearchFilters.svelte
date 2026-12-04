<!--
  The catalogue's search and filters, in its drawer: words to find, which versions of Foundry VTT and of a game system
  the packages' releases must work with, and the listing's tags. It is a plain form, its fields named as the page's URL
  names the filters (`PARAMS`), sent by GET to the home page, where the catalogue is browsed, so that a search can be linked to and works without
  JavaScript; "Clear all" goes back to the page without them. The tags show five at first, scrolling to the rest,
  and more at once on asking; the buttons stay along the drawer's foot, below the filters, which scroll above them.
-->
<script lang="ts">
  import { Button, ExpandableList, Field } from '@mondarth/ui';

  import { resolve } from '$app/paths';

  import { filterProblems, filtersQuery, PARAMS, readFilters, tagName } from '#lib/browse.js';
  import { m } from '#lib/paraglide/messages.js';

  import type { BrowseFilters, FilterOptions } from '#lib/browse.js';

  interface Props {
    /** The filters as they are, from the page's URL. */
    filters: BrowseFilters;
    /** What there is to choose from. */
    options: FilterOptions;
    /** Saves the search and filters as they are entered, as the home page's URL query; none, for someone not signed in. */
    onSave?: ((query: string) => void) | undefined;
    /**
     * Searches with what is entered, as the home page's URL query, each time it is applied, even as it was; none, and
     * the form is sent as it is, to the home page.
     */
    onSearch?: ((query: string) => void) | undefined;
  }

  let { filters, options, onSave, onSearch }: Props = $props();

  /**
   * What is entered, whether applied or not, written as the page writes its URL.
   * @param form - The form
   * @returns The search and filters, as the URL's query
   */
  function entered(form: HTMLFormElement): string {
    const values = [...new FormData(form)].map(([key, value]) => [key, typeof value === 'string' ? value : '']);
    return filtersQuery(readFilters(new URLSearchParams(values)));
  }

  /** Saving, for someone signed in: what is entered, from the form the button is in. */
  const save = $derived.by(() => {
    const saveTo = onSave;
    return saveTo === undefined
      ? undefined
      : (event: MouseEvent & { currentTarget: HTMLButtonElement }) => {
          const { form } = event.currentTarget;
          if (form !== null) saveTo(entered(form));
        };
  });

  /**
   * Searching, where the page gives the way: what is entered, from the form, each time it is applied, even as it was,
   * which a navigation to the page already shown would not reload. Without, the form is sent as it is.
   */
  const submit = $derived.by(() => {
    const searchWith = onSearch;
    return searchWith === undefined
      ? undefined
      : (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
          event.preventDefault();
          searchWith(entered(event.currentTarget));
        };
  });

  const id = $props.id();
  /** The Foundry VTT versions entered, as the form has them before it is sent, to say what is wrong with them. */
  let coreMin = $derived(filters.coreMin);
  let coreMax = $derived(filters.coreMax);
  const problems = $derived(filterProblems({ coreMin, coreMax }));

  /** A tag, as the filters offer it. */
  type Tag = FilterOptions['tags'][number];

  /** How many tags show until all are asked for, so that the button to apply the filters stays in sight. */
  const TAGS_SHOWN = 5;
  /** Whether every tag shows: from the start, if one chosen is past those that show. */
  let allTags = $derived(options.tags.slice(TAGS_SHOWN).some(tag => filters.tags.includes(tag.id)));

  /** How many times the form was cleared: each time, it is made anew, as the filters applied have it. */
  let cleared = $state(0);

  /**
   * Clears what is entered, as well as what is applied: what was entered, but not applied, as when it was only saved,
   * is not in the page's URL, so going to the page without filters may change nothing.
   */
  function clear(): void {
    coreMin = filters.coreMin;
    coreMax = filters.coreMax;
    allTags = options.tags.slice(TAGS_SHOWN).some(tag => filters.tags.includes(tag.id));
    cleared++;
  }
</script>

<form
  class="filters"
  role="search"
  aria-label={m.browse_form_label()}
  method="get"
  action={resolve('/')}
  onsubmit={submit}>
  {#key cleared}
    <!-- The fields scroll on their own, above the buttons, which so never cover any of them. -->
    <div class="fields">
      <Field id="{id}-query" label={m.browse_search()} hint={m.browse_search_hint()} wide>
        {#snippet children(field)}
          <input {...field} type="search" name={PARAMS.query} value={filters.query} autocomplete="off" />
        {/snippet}
      </Field>

      <fieldset class="choice">
        <legend>{m.browse_type_legend()}</legend>
        {#each [['all', m.browse_type_all()], ['module', m.browse_type_modules()], ['system', m.browse_type_systems()]] as const as [kind, label] (kind)}
          <label>
            <input type="radio" name={PARAMS.type} value={kind} checked={filters.type === kind} />
            {label}
          </label>
        {/each}
      </fieldset>

      <fieldset class="choice">
        <legend>{m.browse_sort_legend()}</legend>
        {#each [['relevance', m.browse_sort_relevance()], ['stars', m.browse_sort_stars()]] as const as [sort, label] (sort)}
          <label>
            <input type="radio" name={PARAMS.sort} value={sort} checked={filters.sort === sort} />
            {label}
          </label>
        {/each}
      </fieldset>

      <fieldset>
        <legend>{m.browse_core_legend()}</legend>
        <div class="range">
          <Field id="{id}-core-min" label={m.browse_from()} problem={problems.coreMin}>
            {#snippet children(field)}
              <input
                {...field}
                name={PARAMS.coreMin}
                bind:value={coreMin}
                list="{id}-generations"
                placeholder={m.browse_any()}
                inputmode="decimal"
                autocomplete="off" />
            {/snippet}
          </Field>
          <Field id="{id}-core-max" label={m.browse_to()} problem={problems.coreMax}>
            {#snippet children(field)}
              <input
                {...field}
                name={PARAMS.coreMax}
                bind:value={coreMax}
                list="{id}-generations"
                placeholder={m.browse_any()}
                inputmode="decimal"
                autocomplete="off" />
            {/snippet}
          </Field>
        </div>
        <!-- Its generations, offered as the versions are typed: any build of one may be entered instead. -->
        <datalist id="{id}-generations">
          {#each options.generations as generation (generation)}
            <option value={String(generation)}></option>
          {/each}
        </datalist>
      </fieldset>

      <fieldset>
        <legend>{m.browse_system_legend()}</legend>
        <Field id="{id}-system" label={m.browse_system()} hint={m.browse_system_hint()} wide>
          {#snippet children(field)}
            <input
              {...field}
              name={PARAMS.system}
              value={filters.system}
              list="{id}-systems"
              autocomplete="off"
              spellcheck="false" />
          {/snippet}
        </Field>
        <datalist id="{id}-systems">
          {#each options.systems as system (system.id)}
            <option value={system.id}>{system.title}</option>
          {/each}
        </datalist>
        <div class="range">
          <Field id="{id}-system-min" label={m.browse_from()}>
            {#snippet children(field)}
              <input
                {...field}
                name={PARAMS.systemMin}
                value={filters.systemMin}
                autocomplete="off"
                spellcheck="false" />
            {/snippet}
          </Field>
          <Field id="{id}-system-max" label={m.browse_to()}>
            {#snippet children(field)}
              <input
                {...field}
                name={PARAMS.systemMax}
                value={filters.systemMax}
                autocomplete="off"
                spellcheck="false" />
            {/snippet}
          </Field>
        </div>
      </fieldset>

      {#if options.tags.length > 0}
        <fieldset>
          <legend>{m.browse_tags_legend()}</legend>
          <fieldset class="choice tags-choice">
            <legend>{m.browse_tag_match()}</legend>
            {#each [['any', m.browse_tag_match_any()], ['all', m.browse_tag_match_all()]] as const as [match, label] (match)}
              <label>
                <input type="radio" name={PARAMS.tagMatch} value={match} checked={filters.tagMatch === match} />
                {label}
              </label>
            {/each}
          </fieldset>
          <div class="tags">
            <ExpandableList
              items={options.tags}
              key={(tag: Tag) => tag.id}
              shown={TAGS_SHOWN}
              bind:open={allTags}
              scrollable
              maxHeight="14rem"
              moreLabel={m.browse_tags_more({ count: String(options.tags.length) })}
              lessLabel={m.browse_tags_less()}>
              {#snippet item(tag: Tag)}
                <label>
                  <input type="checkbox" name={PARAMS.tags} value={tag.id} checked={filters.tags.includes(tag.id)} />
                  <span>{tagName(tag.id)}</span>
                  <span class="count">{tag.count}</span>
                </label>
              {/snippet}
            </ExpandableList>
          </div>
        </fieldset>
      {/if}
    </div>

    <div class="actions">
      <Button
        type="submit"
        variant="primary"
        disabled={problems.coreMin !== undefined || problems.coreMax !== undefined}>
        {m.browse_apply()}
      </Button>
      <!-- Saving is for someone signed in: until then, it says so. -->
      <Button
        type="button"
        disabled={onSave === undefined || problems.coreMin !== undefined || problems.coreMax !== undefined}
        aria-describedby={onSave === undefined ? `${id}-save-hint` : undefined}
        onclick={save}>
        {m.browse_save()}
      </Button>
      <a href={resolve('/')} onclick={clear}>{m.browse_clear()}</a>
      {#if onSave === undefined}
        <p class="save-hint" id="{id}-save-hint">{m.browse_save_sign_in()}</p>
      {/if}
    </div>
  {/key}
</form>

<style>
  /* As tall as the drawer, or its pane: the fields scrolling, the buttons below them. */
  .filters {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .fields {
    display: grid;
    flex: 1;
    gap: var(--mdr-space-4);
    align-content: start;
    min-height: 0;
    padding: var(--mdr-space-4);
    overflow-y: auto;
  }

  fieldset {
    display: grid;
    gap: var(--mdr-space-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  legend {
    margin-block-end: var(--mdr-space-2);
    padding: 0;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
    font-weight: var(--mdr-font-weight-strong);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .range {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--mdr-space-3);
    /* A problem below one end leaves the other as it was. */
    align-items: start;
  }

  .range :global(:is(input, select)) {
    box-sizing: border-box;
    width: 100%;
  }

  .range :global(.field) {
    justify-items: stretch;
  }

  .choice {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1) var(--mdr-space-4);
    align-items: center;
  }

  /* A choice in the tags: its legend over its choices as a field's label is, not as the filters' headings are. */
  .tags-choice legend {
    margin-block-end: var(--mdr-space-1);
    color: var(--mdr-color-text);
    font-size: inherit;
    letter-spacing: normal;
    text-transform: none;
  }

  .choice label {
    display: inline-flex;
    gap: var(--mdr-space-1);
    align-items: center;
    cursor: pointer;
  }

  .tags label {
    display: flex;
    gap: var(--mdr-space-2);
    align-items: center;
    cursor: pointer;
  }

  .count {
    margin-inline-start: auto;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
    font-variant-numeric: tabular-nums;
  }

  /* Along the drawer's foot while the filters scroll above it, so that applying them is always in sight. */
  .save-hint {
    flex-basis: 100%;
    margin: 0;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  /* Below the fields, never over them: in sight however far they scroll. */
  .actions {
    display: flex;
    flex-shrink: 0;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-4);
    align-items: center;
    padding: var(--mdr-space-3) var(--mdr-space-4);
    border-top: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    background: var(--mdr-color-surface);
  }
</style>
