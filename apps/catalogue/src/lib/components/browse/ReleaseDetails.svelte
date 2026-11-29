<!--
  A release of a package in full, in its entry's details: which versions of Foundry VTT and which game systems it
  works with, what it needs, and where its manifest, its download, its notes and its project are. Until the catalogue
  has read its manifest, it is as Foundry VTT's listing gives it, which says what is not known yet; while the catalogue
  reads it, a badge says so, and goes when its details come.
-->
<script lang="ts">
  import { Badge } from '@mondarth/ui';

  import { compatibilityText } from '#lib/browse.js';
  import { m } from '#lib/paraglide/messages.js';

  import type { ReleaseDetails, Requirement } from '#lib/browse.js';

  interface Props {
    details: ReleaseDetails;
  }

  let { details }: Props = $props();

  const links = $derived(
    [
      { href: details.manifest, label: m.details_manifest() },
      { href: details.download, label: m.details_download() },
      { href: details.notes, label: m.details_notes() },
      { href: details.url, label: m.details_project() },
    ].flatMap(({ href, label }) => (href === null ? [] : [{ href, label }])),
  );
</script>

{#snippet requirements(list: readonly Requirement[], none: string, versionsKnown: boolean)}
  {#if list.length === 0}
    <dd>{none}</dd>
  {:else}
    {#each list as requirement (`${requirement.type}:${requirement.id}`)}
      <dd>
        <span class="name">{requirement.title ?? requirement.id}</span>
        {#if requirement.title !== null}<code>{requirement.id}</code>{/if}
        <span class="range">{versionsKnown ? compatibilityText(requirement) : m.details_versions_unknown()}</span>
      </dd>
    {/each}
  {/if}
{/snippet}

{#if details.crawling}
  <p class="crawling" role="status">
    <Badge tone="info">{m.details_crawling_badge()}</Badge>
    <span>{m.details_crawling()}</span>
  </p>
{/if}
<dl class="details">
  <dt>{m.details_foundry()}</dt>
  <dd>{compatibilityText(details.compatibility)}</dd>
  <dt>{m.details_systems()}</dt>
  {@render requirements(details.systems, m.details_any_system(), details.declared)}
  <dt>{m.details_requires()}</dt>
  {@render requirements(
    details.requires,
    details.declared ? m.details_requires_none() : m.details_requires_unknown(),
    details.declared,
  )}
  {#if links.length > 0}
    <dt>{m.details_links()}</dt>
    <dd>
      <ul class="links">
        {#each links as link (link.label)}
          <li><a href={link.href} rel="external noopener" target="_blank">{link.label}</a></li>
        {/each}
      </ul>
    </dd>
  {/if}
</dl>

<style>
  .crawling {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2);
    align-items: center;
    margin: 0 0 var(--mdr-space-3);
    color: var(--mdr-color-text-muted);
  }

  .details {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--mdr-space-2) var(--mdr-space-4);
    margin: 0;
  }

  dt {
    grid-column: 1;
    color: var(--mdr-color-text-muted);
    font-weight: var(--mdr-font-weight-strong);
  }

  dd {
    grid-column: 2;
    margin: 0;
  }

  .name {
    font-weight: var(--mdr-font-weight-strong);
  }

  code {
    margin-inline: var(--mdr-space-1);
    color: var(--mdr-color-text-muted);
    font-family: var(--mdr-font-family-mono);
    font-size: var(--mdr-font-size-small);
  }

  .range::before {
    content: '· ' / '';
    color: var(--mdr-color-text-muted);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (width < 30rem) {
    .details {
      grid-template-columns: minmax(0, 1fr);
    }

    dt,
    dd {
      grid-column: 1;
    }
  }
</style>
