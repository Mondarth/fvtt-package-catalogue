<!--
  The catalogue's search and filters, in its drawer: words to find, which versions of Foundry VTT and of a game system
  the packages' releases must work with, and the listing's tags. It is a plain form, its fields named as the page's URL
  names the filters (`PARAMS`), sent by GET to the home page, where the catalogue is browsed, so that a search can be linked to and works without
  JavaScript; "Clear all" goes back to the page without them.
-->
<script lang="ts">
  import { Button, Field } from '@mondarth/ui';

  import { resolve } from '$app/paths';

  import { filterProblems, PARAMS, tagName } from '#lib/browse.js';
  import { m } from '#lib/paraglide/messages.js';

  import type { BrowseFilters, FilterOptions } from '#lib/browse.js';

  interface Props {
    /** The filters as they are, from the page's URL. */
    filters: BrowseFilters;
    /** What there is to choose from. */
    options: FilterOptions;
  }

  let { filters, options }: Props = $props();

  const id = $props.id();
  /** The Foundry VTT generations chosen, as the form has them before it is sent, to say when they are reversed. */
  let coreMin = $derived(filters.coreMin);
  let coreMax = $derived(filters.coreMax);
  const problems = $derived(filterProblems({ ...filters, coreMin, coreMax }));
</script>

<form class="filters" role="search" aria-label={m.browse_form_label()} method="get" action={resolve('/')}>
  <Field id="{id}-query" label={m.browse_search()} hint={m.browse_search_hint()} wide>
    {#snippet children(field)}
      <input {...field} type="search" name={PARAMS.query} value={filters.query} autocomplete="off" />
    {/snippet}
  </Field>

  <fieldset>
    <legend>{m.browse_core_legend()}</legend>
    <div class="range">
      <Field id="{id}-core-min" label={m.browse_from()}>
        {#snippet children(field)}
          <select {...field} name={PARAMS.coreMin} bind:value={coreMin}>
            <option value="">{m.browse_any()}</option>
            {#each options.generations as generation (generation)}
              <option value={String(generation)}>{generation}</option>
            {/each}
          </select>
        {/snippet}
      </Field>
      <Field id="{id}-core-max" label={m.browse_to()} problem={problems.coreMax}>
        {#snippet children(field)}
          <select {...field} name={PARAMS.coreMax} bind:value={coreMax}>
            <option value="">{m.browse_any()}</option>
            {#each options.generations as generation (generation)}
              <option value={String(generation)}>{generation}</option>
            {/each}
          </select>
        {/snippet}
      </Field>
    </div>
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
          <input {...field} name={PARAMS.systemMin} value={filters.systemMin} autocomplete="off" spellcheck="false" />
        {/snippet}
      </Field>
      <Field id="{id}-system-max" label={m.browse_to()}>
        {#snippet children(field)}
          <input {...field} name={PARAMS.systemMax} value={filters.systemMax} autocomplete="off" spellcheck="false" />
        {/snippet}
      </Field>
    </div>
  </fieldset>

  {#if options.tags.length > 0}
    <fieldset>
      <legend>{m.browse_tags_legend()}</legend>
      <fieldset class="match">
        <legend>{m.browse_tag_match()}</legend>
        {#each [['any', m.browse_tag_match_any()], ['all', m.browse_tag_match_all()]] as const as [match, label] (match)}
          <label>
            <input type="radio" name={PARAMS.tagMatch} value={match} checked={filters.tagMatch === match} />
            {label}
          </label>
        {/each}
      </fieldset>
      <ul class="tags">
        {#each options.tags as tag (tag.id)}
          <li>
            <label>
              <input type="checkbox" name={PARAMS.tags} value={tag.id} checked={filters.tags.includes(tag.id)} />
              <span>{tagName(tag.id)}</span>
              <span class="count">{tag.count}</span>
            </label>
          </li>
        {/each}
      </ul>
    </fieldset>
  {/if}

  <div class="actions">
    <Button type="submit" variant="primary" disabled={problems.coreMax !== undefined}>{m.browse_apply()}</Button>
    <a href={resolve('/')}>{m.browse_clear()}</a>
  </div>
</form>

<style>
  .filters {
    display: grid;
    gap: var(--mdr-space-4);
    padding: var(--mdr-space-4);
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
  }

  .range :global(:is(input, select)) {
    box-sizing: border-box;
    width: 100%;
  }

  .range :global(.field) {
    justify-items: stretch;
  }

  .match {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1) var(--mdr-space-4);
    align-items: center;
  }

  /* Over its choices as a field's label is, not as the filters' headings are. */
  .match legend {
    margin-block-end: var(--mdr-space-1);
    color: var(--mdr-color-text);
    font-size: inherit;
    letter-spacing: normal;
    text-transform: none;
  }

  .match label {
    display: inline-flex;
    gap: var(--mdr-space-1);
    align-items: center;
    cursor: pointer;
  }

  .tags {
    display: grid;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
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

  .actions {
    display: flex;
    gap: var(--mdr-space-4);
    align-items: center;
  }
</style>
