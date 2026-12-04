<!--
  The catalogue's list: the packages that meet the search and filters, how many there are, and, when none do, a way
  back to them all. It starts with a page of them; as its end comes into sight, the next page is asked for
  (`loadPage`) and added, and so on to the last, so that the list scrolls on. Its "More packages" link does the same
  from the keyboard, and, without JavaScript, or without `loadPage`, goes to the next page, keeping the search and
  filters, as "Previous" goes back.
-->
<script lang="ts">
  import { Button } from '@mondarth/ui';
  import { untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';

  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { stars } from '#lib/star-memory.svelte.js';
  import PackageEntry from './PackageEntry.svelte';

  import { PAGE_PARAM } from '#lib/browse.js';

  import type { BrowseEntry, BrowseResults, LoadDetails, StarAnswer } from '#lib/browse.js';
  import type { StarMemory } from '#lib/star-memory.svelte.js';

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
    /** Asks for a page of the results, to add as the list scrolls on; none, and the list goes page by page. */
    loadPage?: ((page: number) => Promise<BrowseResults>) | undefined;
    /** Which of the packages shown the user signed in starred, by key; none for someone not signed in. */
    starred?: readonly string[] | null;
    /**
     * Gives a package the user's star, or takes it back, answering with its stars now; none, and the stars are shown
     * but cannot be changed.
     */
    onStar?: ((entry: BrowseEntry, starred: boolean) => Promise<StarAnswer>) | undefined;
    /** The subscriber's favourites, by key; none, and no hearts are shown, as for anyone not subscribed. */
    favourites?: ReadonlySet<string> | null;
    /** Makes a package one of the subscriber's favourites, or takes it back; failing, the list says so. */
    onFavourite?: ((entry: BrowseEntry, favourite: boolean) => Promise<void>) | undefined;
    /** The stars the user changed, kept across searches: the page's own, unless given. */
    memory?: StarMemory;
    /** The project open, which each package can be added to; none while none is open. */
    addTo?:
      | {
          readonly name: string;
          readonly hypothetical?: boolean;
          readonly onAdd: (entry: BrowseEntry, version: string) => void;
        }
      | undefined;
  }

  let {
    entries,
    total,
    loadDetails,
    page = 1,
    pages = 1,
    query = '',
    loadPage,
    addTo,
    starred = null,
    onStar,
    favourites = null,
    onFavourite,
    memory = stars,
  }: Props = $props();

  /** The pages added as the list scrolled on, and the last of them. */
  let added: BrowseEntry[] = $state([]);
  let last = $derived(page);
  let loading = $state(false);
  let failed = $state(false);

  const keyOf = (entry: BrowseEntry) => `${entry.type}:${entry.id}`;

  /** Those starred of the pages added, as each said, for the user signed in. */
  const starredAdded = new SvelteSet<string>();

  /** Whether the user starred a package, as its page says; null for someone not signed in. */
  const pageStarred = (key: string): boolean | null =>
    starred === null ? null : starred.includes(key) || starredAdded.has(key);

  /** A package's stars, and whether the user starred it: with their own change, until the index counts it. */
  const starOf = (entry: BrowseEntry) => memory.shown(keyOf(entry), entry.stars, pageStarred(keyOf(entry)));

  /**
   * Gives a package the user's star, or takes it back: shown at once, and kept in its count until the index counts it;
   * as it was, if the catalogue could not save it.
   * @param entry - The package
   * @param save - Asks the catalogue
   */
  async function toggleStar(
    entry: BrowseEntry,
    save: (entry: BrowseEntry, starred: boolean) => Promise<StarAnswer>,
  ): Promise<void> {
    const key = keyOf(entry);
    const change = memory.toggle(key, entry.stars, pageStarred(key) === true);
    try {
      await save(entry, change.starred);
      starFailed = false;
    } catch {
      change.undo();
      starFailed = true;
    }
  }

  /** Whether a favourite could not be saved, which the list says until another is. */
  let favouriteFailed = $state(false);

  /**
   * Makes a package one of the subscriber's favourites, or takes it back, saying so if it could not be saved.
   * @param entry - The package
   * @param want - Whether it is to be one
   * @param save - Saves it
   */
  async function toggleFavourite(
    entry: BrowseEntry,
    want: boolean,
    save: (entry: BrowseEntry, favourite: boolean) => Promise<void>,
  ): Promise<void> {
    try {
      await save(entry, want);
      favouriteFailed = false;
    } catch {
      favouriteFailed = true;
    }
  }

  /** Whether a star could not be saved, which the list says until another is. */
  let starFailed = $state(false);
  /** Every package shown: the first page's, and those added, each once. */
  const shownEntries = $derived.by(() => {
    const keys = new Set(entries.map(keyOf));
    return [...entries, ...added.filter(entry => !keys.has(keyOf(entry)))];
  });

  // A change the index now counts, its page giving another count, is forgotten.
  $effect(() => {
    for (const entry of shownEntries) memory.settle(keyOf(entry), entry.stars);
  });

  /**
   * Add the next page. Those who call it see that none is on its way, and that there is one.
   * @param load - How to ask for it
   */
  async function more(load: (page: number) => Promise<BrowseResults>): Promise<void> {
    loading = true;
    failed = false;
    try {
      const next = await load(last + 1);
      const keys = new Set([...entries, ...added].map(keyOf));
      added = [...added, ...next.entries.filter(entry => !keys.has(keyOf(entry)))];
      for (const key of next.starred ?? []) starredAdded.add(key);
      last = next.page;
    } catch {
      failed = true;
    } finally {
      loading = false;
    }
  }

  /** Where the list ends, and whether it is in sight, or nearly: while it is, more is asked for. */
  let end: HTMLElement | null | undefined = $state();
  let nearEnd = $state(false);
  $effect(() => {
    // Gone with the last page: there is nothing more to ask for.
    if (end === null || end === undefined || loadPage === undefined) return;
    const observer = new IntersectionObserver(
      ([seen]) => {
        nearEnd = seen?.isIntersecting === true;
      },
      // Asked for a little before it is reached, so that the list scrolls on without waiting.
      { rootMargin: '400px 0px' },
    );
    observer.observe(end);
    return () => {
      observer.disconnect();
      nearEnd = false;
    };
  });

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

  // A page added may leave the end in sight still, which the observer, telling only of changes, does not say again.
  $effect(() => {
    const load = loadPage;
    if (load !== undefined && nearEnd && !loading && !failed && last < pages) untrack(() => void more(load));
  });

  /** The next page, from the keyboard, or after asking failed: there is a way to ask, or neither is offered. */
  const askAgain = $derived.by(() => {
    const load = loadPage;
    return load === undefined ? undefined : () => void more(load);
  });

  /** The link to the next page, followed: it is added here, if there is a way to ask for it; else the link is gone to. */
  const onMore = $derived.by(() => {
    const load = loadPage;
    return load === undefined
      ? undefined
      : (event: MouseEvent) => {
          event.preventDefault();
          void more(load);
        };
  });
</script>

<section class="list" aria-labelledby="{id}-heading">
  <header class="head">
    <h2 id="{id}-heading">{m.browse_list_heading()}</h2>
    <p class="count" role="status">{m.browse_count({ count: total.toLocaleString(getLocale()) })}</p>
    {#if starFailed}<p class="failed" role="alert">{m.stars_failed()}</p>{/if}
    {#if favouriteFailed}<p class="failed" role="alert">{m.favourite_failed()}</p>{/if}
  </header>
  {#if entries.length === 0}
    <div class="none">
      <p>{m.browse_none()}</p>
      <a href={resolve('/')}>{m.browse_clear()}</a>
    </div>
  {:else}
    <ul class="entries">
      {#each shownEntries as entry (keyOf(entry))}
        {@const star = starOf(entry)}
        {@const mine = star.starred}
        {@const save = onStar}
        {@const keep = onFavourite}
        {@const isFavourite = favourites?.has(keyOf(entry)) === true}
        <li>
          <PackageEntry
            {entry}
            {loadDetails}
            {addTo}
            star={{
              count: star.count,
              starred: mine,
              // Theirs to change, signed in, where there is a way to save it.
              onToggle:
                mine === null || save === undefined
                  ? undefined
                  : () => {
                      void toggleStar(entry, save);
                    },
            }}
            favourite={favourites === null || keep === undefined
              ? undefined
              : {
                  favourite: isFavourite,
                  onToggle: () => {
                    void toggleFavourite(entry, !isFavourite, keep);
                  },
                }} />
        </li>
      {/each}
    </ul>
    {#if page > 1 || last < pages}
      <nav class="pager" aria-label={m.browse_pages()} bind:this={end}>
        <!-- The home page, resolved, with the page's query: the rule takes no query after `resolve`. -->
        {#if page > 1}
          <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
          <a href={`${resolve('/')}${pageSearch(page - 1)}`} rel="prev">{m.browse_previous()}</a>
        {/if}
        {#if loading}
          <p class="note" role="status">{m.browse_loading_more()}</p>
        {:else if failed}
          <p class="failed" role="alert">{m.browse_more_failed()}</p>
          <Button onclick={askAgain}>{m.browse_retry()}</Button>
        {:else if last < pages}
          <!-- eslint-disable svelte/no-navigation-without-resolve -->
          <a href={`${resolve('/')}${pageSearch(last + 1)}`} rel="next" onclick={onMore}>
            {m.browse_more()}
          </a>
          <!-- eslint-enable svelte/no-navigation-without-resolve -->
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

  .pager p {
    margin: 0;
  }

  .note {
    color: var(--mdr-color-text-muted);
  }

  .failed {
    color: var(--mdr-color-danger);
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
