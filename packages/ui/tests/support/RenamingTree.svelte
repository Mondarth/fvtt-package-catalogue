<!-- A tree whose nodes are renamed from their menus, in place, for the stories. -->
<script lang="ts">
  import Tree from '../../src/Tree.svelte';

  import type { TreeNode } from '../../src/tree.js';

  interface Props {
    /** Told of each renaming. */
    renamed: (id: string, name: string) => void;
  }

  let { renamed }: Props = $props();

  let filters = $state([
    { id: 'f1', label: 'Saved Filter 1' },
    { id: 'f2', label: 'Saved Filter 2' },
  ]);
  const nodes: TreeNode[] = $derived([{ id: 'saved', label: 'Saved filters', children: filters }]);
  let renaming: string | null = $state(null);
</script>

<Tree
  {nodes}
  label="Your catalogue"
  bind:renaming
  menuLabel={(node: TreeNode) => `Actions for ${node.label}`}
  menu={(node: TreeNode) =>
    node.id === 'saved'
      ? []
      : [
          {
            label: 'Rename',
            onSelect: () => {
              renaming = node.id;
            },
          },
        ]}
  renameLabel={(node: TreeNode) => `Name of ${node.label}`}
  onRename={(node: TreeNode, name: string) => {
    renamed(node.id, name);
    filters = filters.map(filter => (filter.id === node.id ? { ...filter, label: name } : filter));
  }} />
