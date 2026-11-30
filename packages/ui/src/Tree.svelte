<!--
  A tree, as of a hierarchy an admin manages: each node's label, a detail beside it, and its children, which open and
  close. It is one stop on the Tab key; the arrow keys move along it, Right and Left open and close a node or move into
  and out of it, Home and End go to its ends, and Enter or Space selects. Where the application gives a menu of what
  can be done with a node, a right-click, Shift+F10 or the Menu key, or the node's own "⋯" button, opens it there.
  The node `renaming` names has its label as a text box, in place, its text chosen: Enter, or leaving it, renames the
  node (`onRename`), unless it is empty or unchanged, and Escape leaves it as it was; either way the focus goes back to
  the node from the keyboard.
-->
<script lang="ts">
  import { contextMenu, openContextMenu } from './context-menu.js';
  import { parentIds, visibleRows } from './tree.js';

  import type { ContextMenuOptions, MenuItem } from './context-menu.js';
  import type { TreeNode } from './tree.js';

  interface Props {
    /** The top nodes. */
    nodes: readonly TreeNode[];
    /** What the tree is, for a screen reader, such as "Services". */
    label: string;
    /** The id of the node selected, if any. */
    selected?: string | null;
    /** The ids of the nodes open: all of them, at first. */
    expanded?: string[];
    /** Selects a node, as a click, Enter or Space does. */
    onSelect?: ((node: TreeNode) => void) | undefined;
    /** What can be done with a node, in a menu; none, and there is no menu. */
    menu?: ((node: TreeNode) => readonly MenuItem[]) | undefined;
    /** What a node's menu is, for a screen reader and its "⋯" button, such as "Actions for Catalogue". */
    menuLabel?: (node: TreeNode) => string;
    /** The id of the node being renamed, in place, if any. */
    renaming?: string | null;
    /** Renames a node, given its new name, trimmed, and not its old one. */
    onRename?: ((node: TreeNode, name: string) => void) | undefined;
    /** What a node's text box is, for a screen reader, such as "Name of Saved Filter 1". */
    renameLabel?: (node: TreeNode) => string;
  }

  let {
    nodes,
    label,
    selected = $bindable(null),
    expanded = $bindable(parentIds(nodes)),
    onSelect,
    menu,
    menuLabel = node => node.label,
    renaming = $bindable(null),
    onRename,
    renameLabel = node => node.label,
  }: Props = $props();

  const open = $derived(new Set(expanded));
  const rows = $derived(visibleRows(nodes, open));
  /** The node the Tab key comes to, and the arrow keys move from. */
  let current = $state<string | null>(null);
  const focusable = $derived(
    rows.some(({ node }) => node.id === current) ? current : (selected ?? rows[0]?.node.id ?? null),
  );
  let tree: HTMLUListElement | undefined = $state();

  const hasChildren = (node: TreeNode) => node.children !== undefined && node.children.length > 0;

  /**
   * Moves the focus to a node's row.
   * @param id - The node's id
   */
  function focus(id: string): void {
    current = id;
    tree?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)?.focus();
  }

  /**
   * Opens a node, or closes it.
   * @param id - The node's id
   * @param on - Open or not
   */
  function toggle(id: string, on: boolean): void {
    expanded = on ? [...new Set([...expanded, id])] : expanded.filter(other => other !== id);
  }

  /**
   * Selects a node.
   * @param node - The node
   */
  function select(node: TreeNode): void {
    selected = node.id;
    current = node.id;
    onSelect?.(node);
  }

  /**
   * A node's menu: what can be done with it, opened under its row from the keyboard or its "⋯" button.
   * @param node - The node
   * @returns The menu
   */
  function menuOf(node: TreeNode): ContextMenuOptions {
    return {
      items: menu?.(node) ?? [],
      label: menuLabel(node),
      anchor: tree?.querySelector<HTMLElement>(`[data-id="${CSS.escape(node.id)}"] > .row`),
    };
  }

  /**
   * Finishes renaming a node: renames it, if the name is new and not empty.
   * @param node - The node
   * @param name - What was entered, or nothing, to leave it as it was
   * @param refocus - Whether the focus goes back to the node, as from the keyboard
   */
  function finishRenaming(node: TreeNode, name: string | undefined, refocus: boolean): void {
    // Once: Enter's removing the text box blurs it too.
    if (renaming !== node.id) return;
    renaming = null;
    const trimmed = name?.trim() ?? '';
    if (trimmed !== '' && trimmed !== node.label) onRename?.(node, trimmed);
    if (refocus) focus(node.id);
  }

  /**
   * The text box a node is renamed in takes the focus, its text chosen, to be typed over.
   * @param input - The text box
   */
  const chosen = (input: HTMLInputElement) => {
    input.focus();
    input.select();
  };

  /**
   * Moves along the tree from the keyboard.
   * @param event - The key pressed
   * @param node - The node whose row has the focus
   * @param parent - Its parent's id
   */
  function onKeydown(event: KeyboardEvent, node: TreeNode, parent: string | null): void {
    // Only the row's own keys: not those of what is within it.
    if (event.target !== event.currentTarget) return;
    const at = rows.findIndex(row => row.node.id === node.id);
    const go = (index: number) => {
      const row = rows[index];
      if (row !== undefined) focus(row.node.id);
    };
    switch (event.key) {
      case 'ArrowDown':
        go(at + 1);
        break;
      case 'ArrowUp':
        go(at - 1);
        break;
      case 'Home':
        go(0);
        break;
      case 'End':
        go(rows.length - 1);
        break;
      case 'ArrowRight':
        if (!hasChildren(node)) return;
        if (open.has(node.id)) go(at + 1);
        else toggle(node.id, true);
        break;
      case 'ArrowLeft':
        if (hasChildren(node) && open.has(node.id)) toggle(node.id, false);
        else if (parent !== null) focus(parent);
        else return;
        break;
      case 'Enter':
      case ' ':
        select(node);
        break;
      default:
        return;
    }
    event.preventDefault();
  }
</script>

{#snippet branch(list: readonly TreeNode[], level: number, parent: string | null)}
  {#each list as node (node.id)}
    {@const children = hasChildren(node)}
    <li
      role="treeitem"
      data-id={node.id}
      aria-level={level}
      aria-selected={node.id === selected}
      aria-expanded={children ? open.has(node.id) : undefined}
      tabindex={node.id === focusable ? 0 : -1}
      onkeydown={event => {
        onKeydown(event, node, parent);
      }}
      onfocus={event => {
        if (event.target === event.currentTarget) current = node.id;
      }}
      {@attach contextMenu(() => menuOf(node))}>
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div
        class={['row', { selected: node.id === selected, muted: node.muted === true }]}
        style:--depth={level - 1}
        onclick={() => {
          select(node);
        }}>
        {#if children}
          <span
            class="caret"
            aria-hidden="true"
            onclick={event => {
              event.stopPropagation();
              toggle(node.id, !open.has(node.id));
            }}>
            {open.has(node.id) ? '▾' : '▸'}
          </span>
        {:else}
          <span class="caret" aria-hidden="true"></span>
        {/if}
        {#if node.id === renaming}
          <input
            class="rename"
            value={node.label}
            aria-label={renameLabel(node)}
            {@attach chosen}
            onclick={event => {
              event.stopPropagation();
            }}
            onkeydown={event => {
              if (event.key === 'Enter') {
                event.preventDefault();
                finishRenaming(node, event.currentTarget.value, true);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                finishRenaming(node, undefined, true);
              }
            }}
            onblur={event => {
              finishRenaming(node, event.currentTarget.value, false);
            }} />
        {:else}
          <span class="label">{node.label}</span>
        {/if}
        {#if node.detail !== undefined}
          <span class="detail">{node.detail}</span>
        {/if}
        {#if menu !== undefined}
          <button
            type="button"
            class="more"
            tabindex="-1"
            aria-label={menuLabel(node)}
            aria-haspopup="menu"
            onclick={event => {
              event.stopPropagation();
              const options = menuOf(node);
              const item = event.currentTarget.closest<HTMLElement>('[role="treeitem"]') ?? undefined;
              openContextMenu(options, options.anchor ?? event.currentTarget, item);
            }}>
            ⋯
          </button>
        {/if}
      </div>
      {#if children && open.has(node.id)}
        <ul role="group">
          {@render branch(node.children ?? [], level + 1, node.id)}
        </ul>
      {/if}
    </li>
  {/each}
{/snippet}

<ul class="tree" role="tree" aria-label={label} bind:this={tree}>
  {@render branch(nodes, 1, null)}
</ul>

<style>
  .tree,
  .tree ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  [role='treeitem'] {
    outline: none;
  }

  .row {
    display: flex;
    gap: var(--mdr-space-2);
    align-items: center;
    padding: var(--mdr-space-1) var(--mdr-space-2);
    padding-inline-start: calc(var(--mdr-space-2) + var(--depth) * var(--mdr-space-5));
    border-radius: var(--mdr-radius-small);
    cursor: pointer;
  }

  /* As wide as the label it takes the place of may grow. */
  .rename {
    flex: 1;
    min-width: 0;
    padding: 0 var(--mdr-space-1);
    font: inherit;
  }

  .row:hover {
    background: var(--mdr-color-subtle);
  }

  [role='treeitem']:focus-visible > .row {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: -2px;
  }

  .row.selected {
    background: var(--mdr-color-subtle);
    box-shadow: inset var(--mdr-border-width-rule) 0 0 var(--mdr-color-accent);
    font-weight: var(--mdr-font-weight-strong);
  }

  .row.muted .label {
    color: var(--mdr-color-text-muted);
  }

  .caret {
    flex: none;
    width: 1em;
    color: var(--mdr-color-text-muted);
    text-align: center;
  }

  .label {
    flex: 1;
    min-width: 0;
  }

  .detail {
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  /* Shown on the row's hover or focus, for a pointer that cannot right-click, such as a finger. */
  .more {
    flex: none;
    padding: 0 var(--mdr-space-2);
    border: 0;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text-muted);
    font: inherit;
    line-height: 1.4;
    cursor: pointer;
    opacity: 0;
  }

  .row:hover .more,
  [role='treeitem']:focus-visible > .row .more,
  .more:focus-visible {
    opacity: 1;
  }

  .more:hover {
    background: var(--mdr-color-border);
    color: var(--mdr-color-text);
  }

  @media (hover: none) {
    .more {
      opacity: 1;
    }
  }
</style>
