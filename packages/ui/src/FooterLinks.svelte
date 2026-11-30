<!--
  The links at the foot of every page, the same on every Mondarth site: the Terms, and what is stored. Each site gives
  their addresses and words; they wrap onto more lines on a narrow page. At the far right, the site's version, as
  `v1.2.3`, which a screen reader hears in the site's own words, such as "Version 1.2.3".
-->
<script lang="ts">
  interface Props {
    /** The links, in order. */
    links: readonly { readonly href: string; readonly label: string }[];
    /** The site's version, and what it is said as; none, and none is shown. */
    version?: { readonly number: string; readonly label: string } | undefined;
  }

  let { links, version }: Props = $props();
</script>

<div class="foot">
  <ul class="links">
    {#each links as link (link.href)}
      <li><a href={link.href}>{link.label}</a></li>
    {/each}
  </ul>
  {#if version}
    <p class="version">
      <span aria-hidden="true">v{version.number}</span>
      <span class="mdr-visually-hidden">{version.label}</span>
    </p>
  {/if}
</div>

<style>
  .foot {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-5);
    align-items: baseline;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--mdr-space-2) var(--mdr-space-5);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* At the far right, however the links wrap. */
  .version {
    margin: 0 0 0 auto;
    font-family: var(--mdr-font-family-mono);
    font-variant-numeric: tabular-nums;
  }
</style>
