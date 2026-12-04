<!--
  The signed-in user's own part of the catalogue, above the search and filters: a tree of their projects, each with its
  hypotheticals, and the filters they saved.

  Projects are a subscriber's. Selecting a project, or one of its hypotheticals, opens it; their menus make, rename and
  delete them, and "Projects" makes one, or restores one deleted in the last day. Someone without a subscription is
  told projects are a subscriber's, and someone whose subscription lapsed that theirs are read-only, each with the way
  to the accounts' Subscription page: they may open theirs, but not change them.

  A saved filter's menu applies it, as the filters' own Apply would, renames it, in place, or deletes it; the saved
  filters' own menu offers those deleted in the last day, to restore one, while there is one.

  A subscriber's favourites, the packages they marked with a heart, are listed by title, in the order made: selecting
  one, or its menu's Show, searches for it, and its menu takes it from their favourites; read-only, once their
  subscription lapsed. Someone who never subscribed has none, and no such list.
-->
<script lang="ts">
  import { Notice, parentIds, Tree } from '@mondarth/ui';
  import { tick, untrack } from 'svelte';

  import { m } from '#lib/paraglide/messages.js';
  import { projectNodeId } from '#lib/projects.js';

  import type { MenuItem, TreeNode } from '@mondarth/ui';
  import type { FavouritePackage, SavedFilter, Subscription } from '#lib/browse.js';
  import type { Hypothetical, Project, ProjectActions } from '#lib/projects.js';

  interface Props {
    /** The filters they saved, in the order saved. */
    savedFilters: readonly SavedFilter[];
    /** Where they stand with the catalogue's subscription. */
    subscription: Subscription;
    /** The accounts' Subscription page, to subscribe or renew. */
    subscribeHref: string;
    /** Applies a saved filter. */
    onApply: (filter: SavedFilter) => void;
    /** Renames a saved filter. */
    onRename: (filter: SavedFilter, name: string) => void;
    /** Deletes a saved filter. */
    onDelete: (filter: SavedFilter) => void;
    /** How many filters they deleted in the last day, which can be restored. */
    restorable: number;
    /** Offers the filters deleted in the last day, to restore one. */
    onRestoreDeleted: () => void;
    /** Their projects, in the order made. */
    projects?: readonly Project[];
    /** How many projects they deleted in the last day, which can be restored. */
    restorableProjects?: number;
    /** Which project each hypothetical they deleted in the last day is of, by its id, one each: those restorable. */
    restorableHypotheticals?: readonly number[];
    /** The node of the project, or hypothetical, open, if any. */
    open?: string | null;
    /** What can be done with projects. */
    projectActions?: ProjectActions | undefined;
    /** Their favourites, in the order made; none, and no list, for someone who never subscribed. */
    favourites?: readonly FavouritePackage[] | null;
    /** Shows a favourite: searches for it. */
    onShowFavourite?: ((favourite: FavouritePackage) => void) | undefined;
    /** Takes a favourite from their favourites. */
    onRemoveFavourite?: ((favourite: FavouritePackage) => void) | undefined;
  }

  let {
    savedFilters,
    subscription,
    subscribeHref,
    onApply,
    onRename,
    onDelete,
    restorable,
    onRestoreDeleted,
    projects = [],
    restorableProjects = 0,
    restorableHypotheticals = [],
    open = null,
    projectActions,
    favourites = null,
    onShowFavourite,
    onRemoveFavourite,
  }: Props = $props();

  /** Whether projects can be changed: a subscriber's. */
  const editing = $derived(subscription === 'active' && projectActions !== undefined);

  /** A favourite's node's id. */
  const favouriteId = (favourite: FavouritePackage) => `favourite-${favourite.type}:${favourite.id}`;
  const favouriteOf = (node: TreeNode) => favourites?.find(favourite => favouriteId(favourite) === node.id);

  /** A saved filter's node's id. */
  const nodeId = (filter: SavedFilter) => `filter-${String(filter.id)}`;
  const filterOf = (node: TreeNode) => savedFilters.find(filter => nodeId(filter) === node.id);

  /** The project, and hypothetical, a node is, if it is one. */
  function projectOf(node: TreeNode): { project: Project; hypothetical?: Hypothetical } | undefined {
    for (const project of projects) {
      if (projectNodeId(project) === node.id) return { project };
      const hypothetical = project.hypotheticals.find(kept => projectNodeId(project, kept) === node.id);
      if (hypothetical !== undefined) return { project, hypothetical };
    }
    return undefined;
  }

  const nodes: TreeNode[] = $derived([
    {
      id: 'projects',
      label: m.projects_heading(),
      ...(projects.length === 0 && { detail: m.projects_none() }),
      children: projects.map(project => ({
        id: projectNodeId(project),
        label: project.name,
        children: project.hypotheticals.map(hypothetical => ({
          id: projectNodeId(project, hypothetical),
          label: hypothetical.name,
        })),
      })),
    },
    {
      id: 'saved-filters',
      label: m.saved_filters_heading(),
      ...(savedFilters.length === 0 && { detail: m.saved_filters_none() }),
      children: savedFilters.map(filter => ({ id: nodeId(filter), label: filter.name })),
    },
    ...(favourites === null
      ? []
      : [
          {
            id: 'favourites',
            label: m.favourites_heading(),
            ...(favourites.length === 0 && { detail: m.favourites_none() }),
            children: favourites.map(favourite => ({ id: favouriteId(favourite), label: favourite.title })),
          },
        ]),
  ]);

  let renaming: string | null = $state(null);
  // Open throughout, at first: both headings, even while empty, so that what is added shows, and every project's
  // hypotheticals.
  let expanded = $state(['projects', 'saved-filters', 'favourites', ...parentIds(untrack(() => nodes))]);

  /** The node selected: the project, or hypothetical, open, or a saved filter just made. */
  let selected: string | null = $state(untrack(() => open));
  let section: HTMLElement | undefined = $state();

  /**
   * Selects a node, opening what it is in and scrolling it into view.
   * @param id - The node's id
   */
  async function reveal(id: string): Promise<void> {
    selected = id;
    const parent = projects.find(project => project.hypotheticals.some(kept => projectNodeId(project, kept) === id));
    const within = [id.startsWith('filter-') ? 'saved-filters' : 'projects'];
    if (parent !== undefined) within.push(projectNodeId(parent));
    const closed = within.filter(kept => !expanded.includes(kept));
    if (closed.length > 0) expanded = [...expanded, ...closed];
    await tick();
    section?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  // What is opened, as when made, is selected and shown; closed, it is selected no more, but a saved filter is kept.
  $effect(() => {
    const now = open;
    untrack(() => {
      if (now !== null) void reveal(now);
      else if (selected?.startsWith('filter-') !== true) selected = null;
    });
  });

  // A saved filter just made is selected and shown.
  let filtersKnown = untrack(() => new Set(savedFilters.map(filter => filter.id)));
  $effect(() => {
    const made = savedFilters.find(filter => !filtersKnown.has(filter.id));
    filtersKnown = new Set(savedFilters.map(filter => filter.id));
    if (made !== undefined) void untrack(() => reveal(nodeId(made)));
  });

  /**
   * What can be done with a project, or one of its hypotheticals: open it, and, for a subscriber, change it.
   * @param node - Its node
   * @param actions - What can be done with projects
   * @param found - The project, and hypothetical, it is
   * @param found.project - The project
   * @param found.hypothetical - The hypothetical, if it is one
   * @returns Its menu
   */
  function projectMenu(
    node: TreeNode,
    actions: ProjectActions,
    { project, hypothetical }: { project: Project; hypothetical?: Hypothetical },
  ): MenuItem[] {
    const disabled = !editing;
    return [
      {
        label: m.project_open(),
        onSelect: () => {
          actions.onOpen(project, hypothetical);
        },
      },
      ...(hypothetical === undefined
        ? [
            {
              label: m.project_new_hypothetical(),
              onSelect: () => {
                actions.onNewHypothetical(project);
              },
              disabled,
            },
            {
              label: m.project_restore_hypothetical(),
              onSelect: () => {
                actions.onRestoreHypotheticals(project);
              },
              disabled: disabled || !restorableHypotheticals.includes(project.id),
            },
          ]
        : []),
      {
        label: m.project_rename(),
        onSelect: () => {
          renaming = node.id;
        },
        disabled,
      },
      {
        label: m.project_delete(),
        onSelect: () => {
          actions.onDelete(project, hypothetical);
        },
        disabled,
      },
    ];
  }

  /**
   * What can be done with a node: with "Projects", make one, or restore one deleted; with a project, or hypothetical,
   * open it, or change it, and with a project, restore one of its hypotheticals deleted; with a saved filter, apply it, rename it or delete it.
   * @param node - The node
   * @returns Its menu
   */
  function menu(node: TreeNode): MenuItem[] {
    if (node.id === 'projects') {
      const actions = projectActions;
      if (actions === undefined) return [];
      return [
        { label: m.projects_new(), onSelect: actions.onNew, disabled: !editing },
        {
          label: m.projects_restore(),
          onSelect: actions.onRestoreDeleted,
          disabled: !editing || restorableProjects === 0,
        },
      ];
    }
    // The saved filters', to restore one deleted, while there is one.
    if (node.id === 'saved-filters')
      return [{ label: m.saved_filters_restore(), onSelect: onRestoreDeleted, disabled: restorable === 0 }];
    const found = projectOf(node);
    if (found !== undefined && projectActions !== undefined) return projectMenu(node, projectActions, found);
    const favourite = favouriteOf(node);
    if (favourite !== undefined)
      return [
        {
          label: m.favourite_show(),
          onSelect: () => {
            onShowFavourite?.(favourite);
          },
        },
        {
          label: m.favourite_remove(),
          onSelect: () => {
            onRemoveFavourite?.(favourite);
          },
          // Theirs to change while subscribed.
          disabled: subscription !== 'active',
        },
      ];
    const filter = filterOf(node);
    if (filter === undefined) return [];
    return [
      {
        label: m.saved_filter_apply(),
        onSelect: () => {
          onApply(filter);
        },
      },
      {
        label: m.saved_filter_rename(),
        onSelect: () => {
          renaming = node.id;
        },
      },
      {
        label: m.saved_filter_delete(),
        onSelect: () => {
          onDelete(filter);
        },
      },
    ];
  }

  /**
   * What a node's menu is called.
   * @param node - The node
   * @returns Its name
   */
  function menuLabel(node: TreeNode): string {
    if (node.id === 'saved-filters') return m.saved_filters_actions();
    if (node.id === 'projects') return m.projects_actions();
    if (favouriteOf(node) !== undefined) return m.favourite_actions({ name: node.label });
    return projectOf(node) === undefined
      ? m.saved_filter_actions({ name: node.label })
      : m.project_actions({ name: node.label });
  }
</script>

<section class="yours" aria-label={m.your_panel_label()} bind:this={section}>
  <Tree
    {nodes}
    label={m.your_panel_label()}
    bind:expanded
    bind:renaming
    bind:selected
    {menu}
    {menuLabel}
    onSelect={(node: TreeNode) => {
      const found = projectOf(node);
      if (found !== undefined) projectActions?.onOpen(found.project, found.hypothetical);
      const favourite = favouriteOf(node);
      if (favourite !== undefined) onShowFavourite?.(favourite);
    }}
    renameLabel={(node: TreeNode) =>
      projectOf(node) === undefined
        ? m.saved_filter_rename_label({ name: node.label })
        : m.project_rename_label({ name: node.label })}
    onRename={(node: TreeNode, name: string) => {
      const found = projectOf(node);
      if (found !== undefined) {
        projectActions?.onRename(found.project, name, found.hypothetical);
        return;
      }
      const filter = filterOf(node);
      if (filter !== undefined) onRename(filter, name);
    }} />
  {#if subscription === 'none' || subscription === 'lapsed'}
    <div class="notice">
      <Notice type="note" icon>
        {subscription === 'lapsed' ? m.projects_lapsed() : m.projects_subscribe()}
        <a href={subscribeHref} rel="external">
          {subscription === 'lapsed' ? m.projects_renew_link() : m.projects_subscribe_link()}
        </a>
      </Notice>
    </div>
  {/if}
</section>

<style>
  .yours {
    display: grid;
    gap: var(--mdr-space-3);
    padding: var(--mdr-space-3) var(--mdr-space-2);
  }

  .notice {
    padding-inline: var(--mdr-space-2);
  }
</style>
