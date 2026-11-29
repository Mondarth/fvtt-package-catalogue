<!--
  The catalogue's list: each package on this page of those that meet the search and filters, how many there are, the
  way to the other pages, keeping the search and filters, and, when none do, a way back to them all.
-->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import PackageEntry from './PackageEntry.svelte';

  import { PAGE_PARAM } from '#lib/browse.js';

  import type { BrowseEntry, LoadDetails } from '#lib/browse.js';

  interface Props {
    /** The packages to show: this page's. */
    entries: readonly BrowseEntry[];
    /** How many packages meet the search and filters, on every page. */
    total: number;
    /** Asks for a release's details. */
    loadDetails: LoadDetails;
    /** Which page this is, from 1, and how many there are. */
    page?: number;
    pages?: number;
    /** The search and filters, as the URL's query (`filtersQuery`), which the other pages keep. */
    query?: string;
  }

  let { entries, total, loadDetails, page = 1, pages = 1, query = '' }: Props = $props();

  /**
   * The query of a page of the results: the search and filters, and the page, unless it is the first.
   * @param to - Which page
   * @returns The query, with its `?`, or nothing
   */
  const pageSearch = (to: number): string => {
    const search = [query, to > 1 ? `${PAGE_PARAM}=${String(to)}` : ''].filter(Boolean).join('&');
    return search === '' ? '' : `?${search}`;
  };

  const id = $props.id();
</script>

<section class="list" aria-labelledby="{id}-heading">
  <header class="head">
    <h2 id="{id}-heading">{m.browse_list_heading()}</h2>
    <p class="count" role="status">{m.browse_count({ count: total.toLocaleString(getLocale()) })}</p>
  </header>
  {#if entries.length === 0}
    <div class="none">
      <p>{m.browse_none()}</p>
      <a href={resolve('/')}>{m.browse_clear()}</a>
    </div>
  {:else}
    <ul class="entries">
      {#each entries as entry (`${entry.type}:${entry.id}`)}
        <li><PackageEntry {entry} {loadDetails} /></li>
      {/each}
    </ul>
    {#if pages > 1}
      <nav class="pager" aria-label={m.browse_pages()}>
        <!-- The home page, resolved, with the page's query: the rule takes no query after `resolve`. -->
        {#if page > 1}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
          <a href={`${resolve('/')}${pageSearch(page - 1)}`} rel="prev">{m.browse_previous()}</a>
        {/if}
        <span aria-current="page">{m.browse_page_of({ page: String(page), pages: String(pages) })}</span>
        {#if page < pages}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
          <a href={`${resolve('/')}${pageSearch(page + 1)}`} rel="next">{m.browse_next()}</a>
        {/if}
      </nav>
    {/if}
  {/if}
</section>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1) var(--mdr-space-3);
    align-items: baseline;
    padding: var(--mdr-space-3) var(--mdr-space-4);
    border-block-end: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  h2 {
    margin: 0;
    font-size: var(--mdr-font-size-large);
  }

  .count {
    margin: 0;
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  .entries {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .pager {
    display: flex;
    gap: var(--mdr-space-4);
    align-items: center;
    justify-content: center;
    padding: var(--mdr-space-4);
  }

  .pager span {
    color: var(--mdr-color-text-muted);
  }

  .none {
    display: grid;
    gap: var(--mdr-space-2);
    justify-items: start;
    padding: var(--mdr-space-5) var(--mdr-space-4);
  }

  .none p {
    margin: 0;
  }
</style>
