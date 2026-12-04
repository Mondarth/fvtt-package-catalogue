<!--
  The home page: the catalogue, browsed. The search and filters in the drawer, sent as the page's URL, and beside them
  the packages they find, a page at a time; a package's details are asked for as it is opened. The drawer's toggle is
  the layout's, at the top bar's start. A visitor not signed in is told, above the list, what signing in gives;
  someone signed in has their own part of the catalogue above the filters, and saves filters there, which, applied,
  are entered and applied as the filters' own Apply does. A subscriber's project, opened from there, shows above the
  list, which adds packages to it. What the catalogue is for developers is at the foot of every page.
-->
<script lang="ts">
  import { DrawerLayout, SplitPanes, Toast } from '@mondarth/ui';

  import { goto, invalidate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { filtersQuery, NO_FILTERS, PAGE_PARAM, SAVED_FILTERS } from '#lib/browse.js';
  import { BROWSE_DRAWER_ID, getBrowseDrawer } from '#lib/browse-drawer.js';
  import PackageList from '#lib/components/browse/PackageList.svelte';
  import { setFavourite, setStar } from '#lib/stars-client.js';
  import SearchFilters from '#lib/components/browse/SearchFilters.svelte';
  import SignInBanner from '#lib/components/browse/SignInBanner.svelte';
  import YourCatalogue from '#lib/components/browse/YourCatalogue.svelte';
  import { m } from '#lib/paraglide/messages.js';
  import RestoreFilters from '#lib/components/browse/RestoreFilters.svelte';
  import PlanPanel from '#lib/components/projects/PlanPanel.svelte';
  import ProjectPanel from '#lib/components/projects/ProjectPanel.svelte';
  import { ProjectWorkspace } from '#lib/project-workspace.svelte.js';
  import { PROJECTS } from '#lib/projects.js';
  import { lookUpVersions } from '#lib/projects-client.js';
  import { deleteFilter, renameFilter, restoreFilter, saveFilter } from '#lib/saved-filters.js';

  import type {
    FavouritePackage,
    BrowseEntry,
    BrowseResults,
    DeletedFilter,
    LoadDetails,
    ReleaseDetails,
    SavedFilter,
  } from '#lib/browse.js';
  import type { Project, ProjectSetup } from '#lib/projects.js';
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

  /** The accounts' Subscription page, to subscribe or renew, with the way back here. */
  const subscribeHref = $derived(
    `${data.accountsSite}/subscription?next=${encodeURIComponent(page.url.href)}&from=catalogue`,
  );

  /** What the toast says, and what can be done about it, while it shows. */
  let toastOpen = $state(false);
  let toast: { message: string; action?: { label: string; onAction: () => void } } = $state({ message: '' });

  /**
   * Says something in the toast.
   * @param message - What
   * @param action - What can be done about it, if anything
   */
  function tell(message: string, action?: { label: string; onAction: () => void }): void {
    toast = action === undefined ? { message } : { message, action };
    toastOpen = true;
  }

  /**
   * Does something with the saved filters, then has them again, or says it could not be done.
   * @param change - What
   */
  async function changing(change: () => Promise<void>): Promise<void> {
    try {
      await change();
    } catch {
      tell(m.saved_filter_failed());
    }
    await invalidate(SAVED_FILTERS);
  }

  const save = (query: string) =>
    changing(async () => {
      const saved = await saveFilter(query);
      tell(m.saved_filter_saved({ name: saved.name }));
    });

  /**
   * Searches with these filters: the home page with them, its data asked for again even if it is the page shown, so
   * that applying the same filters again shows what changed since, such as a package starred.
   * @param query - The search and filters, as the URL's query
   */
  function search(query: string): void {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the home page, resolved, with the query
    void goto(`${resolve('/')}${query === '' ? '' : `?${query}`}`, { refreshAll: true });
  }

  /** The subscriber's favourites, as the page was given them, then as changed here. */
  let favourites = $derived(data.favourites);
  /** Which packages are their favourites, for the list's hearts: a subscriber's alone. */
  const favouriteKeys = $derived(
    data.signedIn?.subscription === 'active' && favourites !== null
      ? new Set(favourites.map(favourite => `${favourite.type}:${favourite.id}`))
      : null,
  );

  /**
   * Makes a package one of the subscriber's favourites, or takes it back: shown at once, in the list and their own
   * part of the catalogue; as it was, if it could not be saved, which is thrown on.
   * @param favourite - The package
   * @param want - Whether it is to be one
   */
  async function changeFavourite(favourite: FavouritePackage, want: boolean): Promise<void> {
    // Hearts, and their list, are shown only with favourites: there are some to change.
    const before = favourites ?? [];
    const others = before.filter(kept => kept.type !== favourite.type || kept.id !== favourite.id);
    favourites = want ? [...others, favourite] : others;
    try {
      await setFavourite(favourite, want);
    } catch (error) {
      favourites = before;
      throw error;
    }
  }

  /**
   * Takes a favourite from the subscriber's favourites, from their own part of the catalogue, saying so.
   * @param favourite - The package
   */
  async function removeFavourite(favourite: FavouritePackage): Promise<void> {
    try {
      await changeFavourite(favourite, false);
      tell(m.favourite_removed({ name: favourite.title }));
    } catch {
      tell(m.favourite_failed());
    }
  }

  /**
   * Applies a saved filter: its search and filters, entered and applied, as the filters' own Apply does.
   * @param filter - The filter
   */
  function apply(filter: SavedFilter): void {
    search(filter.query);
  }

  const rename = (filter: SavedFilter, name: string) => changing(() => renameFilter(filter, name));

  const remove = (filter: SavedFilter) =>
    changing(async () => {
      await deleteFilter(filter);
      tell(m.saved_filter_deleted({ name: filter.name }), {
        label: m.saved_filter_undo(),
        onAction: () => void changing(() => restoreFilter(filter)),
      });
    });

  /** Whether the filters deleted in the last day are offered, to restore one. */
  let restoreOpen = $state(false);

  /** The project open, and what is done with projects. */
  const workspace = new ProjectWorkspace({
    projects: () => data.projects ?? [],
    tell,
    reload: () => invalidate(PROJECTS),
  });
  /** Whether the projects deleted in the last day are offered, to restore one. */
  let restoreProjectsOpen = $state(false);
  /** The project whose hypotheticals deleted are offered, to restore one, if any. */
  let restoringOf: Project | undefined = $state();
  let restoreHypotheticalsOpen = $state(false);
  const projectActions = workspace.actions(
    () => {
      restoreProjectsOpen = true;
    },
    project => {
      restoringOf = project;
      restoreHypotheticalsOpen = true;
    },
  );
  /** Whether projects can be changed: a subscriber's. */
  const editing = $derived(data.signedIn?.subscription === 'active');

  /**
   * Restores a filter deleted, to the saved filters, and says so.
   * @param filter - The filter
   */
  function restoreDeleted(filter: DeletedFilter): void {
    restoreOpen = false;
    void changing(async () => {
      await restoreFilter(filter);
      tell(m.saved_filter_restored({ name: filter.name }));
    });
  }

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
      {#if data.savedFilters === null}
        <SearchFilters filters={data.filters} options={data.options} onSearch={search} />
      {:else}
        <!-- Their own part of the catalogue above the filters, the share between them theirs to set, and kept. -->
        <SplitPanes direction="rows" share={0.3} label={m.your_panel_resize()} storageKey="catalogue:drawer-panes">
          {#snippet first()}
            <YourCatalogue
              savedFilters={data.savedFilters ?? []}
              subscription={data.signedIn?.subscription ?? null}
              {subscribeHref}
              onApply={apply}
              onRename={(filter: SavedFilter, name: string) => void rename(filter, name)}
              onDelete={(filter: SavedFilter) => void remove(filter)}
              restorable={data.deletedFilters?.length ?? 0}
              onRestoreDeleted={() => {
                restoreOpen = true;
              }}
              projects={data.projects ?? []}
              restorableProjects={data.deletedProjects?.length ?? 0}
              restorableHypotheticals={(data.deletedHypotheticals ?? []).map(deleted => deleted.projectId)}
              open={workspace.node}
              {projectActions}
              {favourites}
              onShowFavourite={(favourite: FavouritePackage) => {
                search(filtersQuery({ ...NO_FILTERS, query: favourite.id, type: favourite.type }));
              }}
              onRemoveFavourite={(favourite: FavouritePackage) => void removeFavourite(favourite)} />
          {/snippet}
          {#snippet second()}
            <SearchFilters
              filters={data.filters}
              options={data.options}
              onSave={(query: string) => void save(query)}
              onSearch={search} />
          {/snippet}
        </SplitPanes>
      {/if}
    {/snippet}
    <!-- Above the list, where the signed-in user's own workspace goes, what signing in gives, to a visitor; that pane, and
      SplitPanes, come with the signed-in parts. Each search starts its entries afresh, closed, at the newest version
      that meets it. -->
    <!-- A project open shows above the list, the share between them theirs to set, and kept. -->
    <SplitPanes
      direction="rows"
      share={0.45}
      label={m.project_panel_resize()}
      storageKey="catalogue:workspace-panes"
      first={workspace.saved === undefined ? undefined : projectPane}>
      {#snippet second()}
        {#if data.signedIn === null}<SignInBanner href={claimHref} />{/if}
        {#key data.results}
          <PackageList
            entries={data.results.entries}
            total={data.results.total}
            page={data.results.page}
            pages={data.results.pages}
            query={filtersQuery(data.filters)}
            {loadDetails}
            {loadPage}
            starred={data.results.starred}
            onStar={setStar}
            favourites={favouriteKeys}
            onFavourite={(entry: BrowseEntry, want: boolean) =>
              changeFavourite({ type: entry.type, id: entry.id, title: entry.title }, want)}
            addTo={workspace.project !== undefined && editing
              ? {
                  name: workspace.hypothetical?.name ?? workspace.project.name,
                  hypothetical: workspace.hypothetical !== undefined,
                  onAdd: (entry: BrowseEntry, version: string) => void workspace.add(entry, version),
                }
              : undefined} />
        {/key}
      {/snippet}
    </SplitPanes>
  </DrawerLayout>
</div>

{#if data.deletedFilters !== null}
  <RestoreFilters bind:open={restoreOpen} deleted={data.deletedFilters} onRestore={restoreDeleted} />
{/if}

{#snippet projectPane()}
  {@const project = workspace.project}
  {@const saved = workspace.saved}
  {#if project !== undefined && saved !== undefined}
    <ProjectPanel
      name={project.name}
      hypothetical={workspace.hypothetical?.name}
      {saved}
      draft={workspace.draft}
      readonly={!editing}
      coreVersions={data.coreVersions ?? []}
      systems={data.options.systems}
      lookUp={lookUpVersions}
      onChange={(setup: ProjectSetup) => {
        workspace.change(setup);
      }}
      required={workspace.required}
      shown={workspace.shown}
      planned={workspace.planned}
      onSave={(setup: ProjectSetup) => void workspace.save(setup)}
      onClose={() => {
        workspace.close();
      }}>
      {#if workspace.hypothetical !== undefined}
        <PlanPanel
          plan={workspace.plan}
          current={workspace.planCurrent}
          unsaved={JSON.stringify(saved) !== JSON.stringify(workspace.draft)}
          planning={workspace.planning}
          readonly={!editing}
          onPlan={() => void workspace.makePlan()}
          onReset={() => void workspace.reset()} />
      {/if}
    </ProjectPanel>
  {/if}
{/snippet}

{#if data.deletedProjects !== null}
  <RestoreFilters
    bind:open={restoreProjectsOpen}
    deleted={data.deletedProjects}
    onRestore={(deleted: { id: number; name: string }) => {
      restoreProjectsOpen = false;
      void workspace.restore(deleted);
    }}
    heading={m.projects_restore_heading()}
    lede={m.projects_restore_lede()}
    none={m.projects_restore_none()} />
{/if}

{#if data.deletedHypotheticals !== null}
  <RestoreFilters
    bind:open={restoreHypotheticalsOpen}
    deleted={data.deletedHypotheticals.filter(deleted => deleted.projectId === restoringOf?.id)}
    onRestore={(deleted: { id: number; name: string }) => {
      restoreHypotheticalsOpen = false;
      void workspace.restoreHypothetical(deleted);
    }}
    heading={m.hypotheticals_restore_heading({ name: restoringOf?.name ?? '' })}
    lede={m.hypotheticals_restore_lede()}
    none={m.hypotheticals_restore_none()} />
{/if}

<Toast bind:open={toastOpen} message={toast.message} action={toast.action} dismissLabel={m.toast_dismiss()} />

<style>
  /* The rest of the main area, below what may come before it, such as a notice; its height given too, so that it fits
     the area however the frame lays it out. */
  .browse {
    flex: 1;
    min-height: 0;
    height: 100%;
  }
</style>
