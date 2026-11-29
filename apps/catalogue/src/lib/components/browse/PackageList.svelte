<!--
  The catalogue's list: each package that meets the search and filters, how many there are, and, when none do, a way
  back to them all.
-->
<script lang="ts">
  import { resolve } from '$app/paths';
  import { m } from '#lib/paraglide/messages.js';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import PackageEntry from './PackageEntry.svelte';

  import type { BrowseEntry, LoadDetails } from '#lib/browse.js';

  interface Props {
    /** The packages to show: this page's. */
    entries: readonly BrowseEntry[];
    /** How many packages meet the search and filters, on every page. */
    total: number;
    /** Asks for a release's details. */
    loadDetails: LoadDetails;
  }

  let { entries, total, loadDetails }: Props = $props();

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
