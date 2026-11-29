<!--
  A package in the catalogue's list: its title, which opens and closes its details, what kind it is, who made it, what
  it is and its tags, and a choice of its versions that meet the filters, the newest first. Opened, its details are
  the chosen version's, asked for as they are first needed (`loadDetails`) and kept: choosing another version shows
  that one's. If they cannot be had, it says so, and offers to try again.
-->
<script lang="ts">
  import { Badge, Button } from '@mondarth/ui';
  import { untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';

  import { tagName } from '#lib/browse.js';
  import { m } from '#lib/paraglide/messages.js';
  import ReleaseDetails from './ReleaseDetails.svelte';

  import type { BrowseEntry, LoadDetails, ReleaseDetails as Details } from '#lib/browse.js';

  interface Props {
    entry: BrowseEntry;
    /** Asks for a release's details. */
    loadDetails: LoadDetails;
    /** Whether its details are showing. */
    expanded?: boolean;
  }

  let { entry, loadDetails, expanded = $bindable(false) }: Props = $props();

  /** The version chosen: the newest that meets the filters, until another is chosen. */
  let version: string | undefined = $derived(entry.versions.at(0));

  const id = $props.id();
  /** The details had, by version, so that going back to one asks for it no more. */
  const kept = new SvelteMap<string, Details>();
  let details: Details | undefined = $state();
  let failed = $state(false);
  /** Which request is the latest, so that an answer to one overtaken by another is not shown. */
  let latest = 0;

  /**
   * Show a version's details, asking for them if they are not had.
   * @param chosen - The version
   */
  async function show(chosen: string): Promise<void> {
    const request = ++latest;
    failed = false;
    details = kept.get(chosen);
    if (details !== undefined) return;
    try {
      const loaded = await loadDetails(entry, chosen);
      kept.set(chosen, loaded);
      if (request === latest) details = loaded;
    } catch {
      if (request === latest) failed = true;
    }
  }

  /** Ask again for the chosen version's details, after they could not be had. */
  function retry(): void {
    if (version !== undefined) void show(version);
  }

  $effect(() => {
    const chosen = version;
    if (expanded && chosen !== undefined) untrack(() => void show(chosen));
  });
</script>

<article class="entry" aria-labelledby="{id}-title">
  <header class="head">
    <h3 class="title" id="{id}-title">
      <button
        type="button"
        class="toggle"
        aria-expanded={expanded}
        aria-controls="{id}-details"
        onclick={() => {
          expanded = !expanded;
        }}>
        <svg class="chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.75" />
        </svg>
        {entry.title}
      </button>
    </h3>
    <code class="id">{entry.id}</code>
    <span class="badges">
      <Badge tone={entry.type === 'system' ? 'info' : 'neutral'}>
        {entry.type === 'system' ? m.browse_type_system() : m.browse_type_module()}
      </Badge>
      {#if entry.premium}<Badge tone="warning">{m.browse_premium()}</Badge>{/if}
    </span>
    {#if entry.versions.length > 0}
      <select class="version" aria-label={m.browse_version_label({ title: entry.title })} bind:value={version}>
        {#each entry.versions as option (option)}
          <option value={option}>{option}</option>
        {/each}
      </select>
    {/if}
  </header>

  {#if entry.author !== null}<p class="author">{m.browse_by({ author: entry.author })}</p>{/if}
  {#if entry.summary !== null}<p class="summary">{entry.summary}</p>{/if}
  {#if entry.tags.length > 0}
    <ul class="tags" aria-label={m.browse_tags_legend()}>
      {#each entry.tags as tag (tag)}<li>{tagName(tag)}</li>{/each}
    </ul>
  {/if}

  <section
    class="details"
    id="{id}-details"
    aria-label={m.browse_details_label({ title: entry.title, version: version ?? '' })}
    hidden={!expanded}>
    {#if version === undefined}
      <p>{m.browse_no_version()}</p>
    {:else if details !== undefined}
      <ReleaseDetails {details} />
    {:else if failed}
      <div class="failure">
        <p class="failed" role="alert">{m.browse_load_failed()}</p>
        <Button onclick={retry}>
          {m.browse_retry()}
        </Button>
      </div>
    {:else}
      <p class="loading" role="status">{m.browse_loading()}</p>
    {/if}
  </section>
</article>

<style>
  .entry {
    display: grid;
    gap: var(--mdr-space-2);
    padding: var(--mdr-space-3) var(--mdr-space-4);
    border-block-end: var(--mdr-border-width-thin) solid var(--mdr-color-border);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-3);
    align-items: center;
  }

  .title {
    margin: 0;
    font-size: var(--mdr-font-size-large);
    line-height: var(--mdr-font-line-height-tight);
  }

  .toggle {
    display: inline-flex;
    gap: var(--mdr-space-1);
    align-items: center;
    padding: var(--mdr-space-1);
    margin-inline-start: calc(-1 * var(--mdr-space-1));
    border: none;
    border-radius: var(--mdr-radius-small);
    background: none;
    color: var(--mdr-color-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .toggle:hover {
    color: var(--mdr-color-accent);
  }

  .toggle:focus-visible {
    outline: var(--mdr-border-width-focus) solid var(--mdr-color-focus);
    outline-offset: var(--mdr-border-width-thin);
  }

  .chevron {
    flex: none;
    transition: transform var(--mdr-duration-fast);
  }

  [aria-expanded='true'] .chevron {
    transform: rotate(90deg);
  }

  @media (prefers-reduced-motion: reduce) {
    .chevron {
      transition: none;
    }
  }

  .id {
    color: var(--mdr-color-text-muted);
    font-family: var(--mdr-font-family-mono);
    font-size: var(--mdr-font-size-small);
  }

  .badges {
    display: inline-flex;
    gap: var(--mdr-space-1);
  }

  .version {
    margin-inline-start: auto;
    font-family: var(--mdr-font-family-mono);
  }

  .author,
  .summary {
    margin: 0;
  }

  .author {
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .tags li {
    padding: 0 var(--mdr-space-2);
    border: var(--mdr-border-width-thin) solid var(--mdr-color-border);
    border-radius: var(--mdr-radius-pill);
    color: var(--mdr-color-text-muted);
    font-size: var(--mdr-font-size-small);
  }

  .details {
    display: grid;
    gap: var(--mdr-space-2);
    margin-block-start: var(--mdr-space-1);
    padding: var(--mdr-space-3);
    border-radius: var(--mdr-radius-small);
    background: var(--mdr-color-subtle);
  }

  .details[hidden] {
    display: none;
  }

  .details p {
    margin: 0;
  }

  .failure {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-3);
    align-items: center;
  }

  .loading {
    color: var(--mdr-color-text-muted);
  }

  .failed {
    color: var(--mdr-color-danger);
  }
</style>
