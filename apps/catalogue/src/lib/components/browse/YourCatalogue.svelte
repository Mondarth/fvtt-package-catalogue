<!--
  The signed-in user's own part of the catalogue, above the search and filters: a tree of their projects and the
  filters they saved. A saved filter's menu applies it, as the filters' own Apply would, renames it, in place, or
  deletes it; the saved filters' own menu offers those deleted in the last day, to restore one, while there is one. Projects are a subscriber's: someone without a subscription is told so, and someone whose subscription
  has lapsed that theirs are read-only, each with the way to the accounts' Subscription page.
-->
<script lang="ts">
  import { Notice, Tree } from '@mondarth/ui';

  import { m } from '#lib/paraglide/messages.js';

  import type { MenuItem, TreeNode } from '@mondarth/ui';
  import type { SavedFilter, Subscription } from '#lib/browse.js';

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
  }

  let { savedFilters, subscription, subscribeHref, onApply, onRename, onDelete, restorable, onRestoreDeleted }: Props =
    $props();

  /** A saved filter's node's id. */
  const nodeId = (filter: SavedFilter) => `filter-${String(filter.id)}`;
  const filterOf = (node: TreeNode) => savedFilters.find(filter => nodeId(filter) === node.id);

  const nodes: TreeNode[] = $derived([
    { id: 'projects', label: m.projects_heading(), detail: m.projects_none() },
    {
      id: 'saved-filters',
      label: m.saved_filters_heading(),
      ...(savedFilters.length === 0 && { detail: m.saved_filters_none() }),
      children: savedFilters.map(filter => ({ id: nodeId(filter), label: filter.name })),
    },
  ]);

  let renaming: string | null = $state(null);
  let expanded = $state(['saved-filters']);

  /**
   * What can be done with a node: with a saved filter, apply it, rename it or delete it.
   * @param node - The node
   * @returns Its menu
   */
  function menu(node: TreeNode): MenuItem[] {
    // The saved filters', to restore one deleted, while there is one.
    if (node.id === 'saved-filters')
      return [{ label: m.saved_filters_restore(), onSelect: onRestoreDeleted, disabled: restorable === 0 }];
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
</script>

<section class="yours" aria-label={m.your_panel_label()}>
  <Tree
    {nodes}
    label={m.your_panel_label()}
    bind:expanded
    bind:renaming
    {menu}
    menuLabel={(node: TreeNode) =>
      node.id === 'saved-filters' ? m.saved_filters_actions() : m.saved_filter_actions({ name: node.label })}
    renameLabel={(node: TreeNode) => m.saved_filter_rename_label({ name: node.label })}
    onRename={(node: TreeNode, name: string) => {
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
