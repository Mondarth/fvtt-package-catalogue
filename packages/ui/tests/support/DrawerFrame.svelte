<!-- A frame for the drawer's stories: a toggle above a DrawerLayout, at a width given, so that it shows as a page would. -->
<script lang="ts">
  import DrawerLayout from '../../src/DrawerLayout.svelte';
  import DrawerToggle from '../../src/DrawerToggle.svelte';

  interface Props {
    /** The frame's width, in pixels. */
    width: number;
    storageKey?: string | undefined;
  }

  let { width, storageKey }: Props = $props();
  let open = $state(true);
</script>

<div style:width="{width}px" style:height="320px" style:border="1px solid var(--mdr-color-border)">
  <div style:padding="var(--mdr-space-2)">
    <DrawerToggle controls="filters" bind:open label="Search and filters" />
  </div>
  <div style:height="260px">
    <DrawerLayout
      id="filters"
      label="Search and filters"
      resizeLabel="Resize the search and filters"
      bind:open
      {storageKey}>
      {#snippet drawer()}<p style:padding="var(--mdr-space-3)">Search, then filters.</p>{/snippet}
      <p style:padding="var(--mdr-space-3)">The catalogue's list.</p>
    </DrawerLayout>
  </div>
</div>
