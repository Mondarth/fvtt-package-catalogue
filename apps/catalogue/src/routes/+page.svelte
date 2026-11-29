<!--
  The home page: the catalogue, browsed. The search and filters in the drawer, sent as the page's URL, and beside them
  the packages they find, a page at a time; a package's details are asked for as it is opened. The drawer's toggle is
  the layout's, at the top bar's start. A visitor not signed in is told, above the list, what signing in gives. What
  the catalogue is for developers is at the foot of every page.
-->
<script lang="ts">
  import { DrawerLayout } from '@mondarth/ui';

  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { filtersQuery, PAGE_PARAM } from '#lib/browse.js';
  import { BROWSE_DRAWER_ID, getBrowseDrawer } from '#lib/browse-drawer.js';
  import PackageList from '#lib/components/browse/PackageList.svelte';
  import SearchFilters from '#lib/components/browse/SearchFilters.svelte';
  import SignInBanner from '#lib/components/browse/SignInBanner.svelte';
  import { m } from '#lib/paraglide/messages.js';

  import type { BrowseResults, LoadDetails, ReleaseDetails } from '#lib/browse.js';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();

  const browseDrawer = getBrowseDrawer();

  /**
   * Signing in, at the accounts, for the free month: on to the page it is claimed on, which offers the way back here.
   */
  const claimHref = $derived(
    `${data.accountsSite}/?next=${encodeURIComponent(
      `/subscription?next=${encodeURIComponent(page.url.href)}&from=catalogue`,
    )}`,
  );

  /**
   * A page of the results of the search and filters shown, from the catalogue, as the list scrolls on.
   * @param page - Which page
   * @returns It
   */
  const loadPage = async (page: number): Promise<BrowseResults> => {
    const query = [filtersQuery(data.filters), `${PAGE_PARAM}=${String(page)}`].filter(Boolean).join('&');
    const response = await fetch(`${resolve('/browse/results')}?${query}`);
    if (!response.ok) throw new Error(`The page could not be had: ${String(response.status)}`);
    return (await response.json()) as BrowseResults;
  };

  /** A release's details, from the catalogue. */
  const loadDetails: LoadDetails = async (entry, version) => {
    const query = new URLSearchParams({ type: entry.type, id: entry.id, version });
    const response = await fetch(`${resolve('/browse/details')}?${query.toString()}`);
    if (!response.ok) throw new Error(`The details could not be had: ${String(response.status)}`);
    return (await response.json()) as ReleaseDetails;
  };
</script>

<h1 class="mdr-visually-hidden">{m.site_title()}</h1>

<div class="browse">
  <DrawerLayout
    id={BROWSE_DRAWER_ID}
    label={m.browse_drawer_label()}
    resizeLabel={m.browse_drawer_resize()}
    storageKey="catalogue:drawer"
    bind:open={browseDrawer.open}>
    {#snippet drawer()}
      <SearchFilters filters={data.filters} options={data.options} />
    {/snippet}
    <!-- Above the list, where the signed-in user's own workspace goes, what signing in gives, to a visitor; that pane, and
      SplitPanes, come with the signed-in parts. Each search starts its entries afresh, closed, at the newest version
      that meets it. -->
    {#if data.signedIn === null}<SignInBanner href={claimHref} />{/if}
    {#key data.results}
      <PackageList
        entries={data.results.entries}
        total={data.results.total}
        page={data.results.page}
        pages={data.results.pages}
        query={filtersQuery(data.filters)}
        {loadDetails}
        {loadPage} />
    {/key}
  </DrawerLayout>
</div>

<style>
  /* The rest of the main area, below what may come before it, such as a notice; its height given too, so that it fits
     the area however the frame lays it out. */
  .browse {
    flex: 1;
    min-height: 0;
    height: 100%;
  }
</style>
